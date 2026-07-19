"""
KrishiMind Pro — Flask ML Microservice
Handles: CNN crop disease detection + Hindi RAG advisory + report-grounded AI chat
"""

import os
import time
import json
import logging
import numpy as np
from flask import Flask, request, jsonify
from flask_cors import CORS
from werkzeug.exceptions import BadRequest

# ── Load environment variables from .env (e.g. GEMINI_API_KEY) ──
# python-dotenv is in requirements.txt, but nothing was actually calling
# load_dotenv() — so a .env file sitting right next to this script was
# silently ignored and GEMINI_API_KEY always came back as None, which is
# why /api/chat always fell back to the "not configured" message even
# with a real key saved in .env.
from dotenv import load_dotenv
load_dotenv()

# ── Logging ──────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s [%(levelname)s] %(name)s — %(message)s'
)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# ── Lazy model loading ────────────────────────────────────
_cnn_model = None
_class_names = None

def get_cnn_model():
    global _cnn_model
    if _cnn_model is None:
        try:
            from tensorflow.keras.models import load_model
            model_path = os.environ.get(
                "CNN_MODEL_PATH",
                os.path.join(BASE_DIR, "models", "wheat_disease_model.keras")
            )
            if os.path.exists(model_path):
                _cnn_model = load_model(model_path)
                logger.info("CNN model loaded from %s", model_path)
            else:
                logger.warning("CNN model not found at %s — using simulation mode", model_path)
        except ImportError:
            logger.warning("TensorFlow not installed — running in simulation mode")
        except Exception as e:
            logger.error("Failed to load CNN model: %s — using simulation mode", e)
    return _cnn_model

def get_class_names():
    """
    Loads the class-index mapping produced during training
    (e.g. train_generator.class_indices saved to class_indices.json)
    and returns an index-ordered list of class names.
    """
    global _class_names
    if _class_names is None:
        class_indices_path = os.environ.get(
            "CLASS_INDICES_PATH",
            os.path.join(BASE_DIR, "models", "class_indices.json")
        )
        try:
            with open(class_indices_path, "r", encoding="utf-8") as f:
                idx_map = json.load(f)  # { "ClassName": index }
            names = [None] * (max(idx_map.values()) + 1)
            for name, idx in idx_map.items():
                names[idx] = name
            _class_names = names
            if len(names) <= 1:
                logger.warning(
                    "class_indices.json only contains %d class(es): %s — "
                    "the model was trained without per-disease subfolders and "
                    "CANNOT distinguish between diseases yet. Predictions will "
                    "always return the same class. Retrain with one subfolder "
                    "per disease (e.g. Healthy/, Yellow_Rust/, Leaf_Blight/) to fix.",
                    len(names), names
                )
        except Exception as e:
            logger.warning("Could not load class_indices.json (%s): %s", class_indices_path, e)
            _class_names = []
    return _class_names

# ── Lazy Gemini client for the report-grounded chat feature ──
_gemini_client = None
CHAT_MODEL = os.environ.get("GEMINI_CHAT_MODEL", "gemini-3.5-flash")

def get_gemini_client():
    """Lazily creates the Gemini client. Returns None (not an error) if
    GEMINI_API_KEY isn't set or the package isn't installed, so /api/chat
    can fall back gracefully instead of crashing the whole service."""
    global _gemini_client
    if _gemini_client is None:
        try:
            from google import genai
            api_key = os.environ.get("GEMINI_API_KEY")
            if api_key:
                _gemini_client = genai.Client(api_key=api_key)
                logger.info("Gemini client initialized (model=%s)", CHAT_MODEL)
            else:
                logger.warning(
                    "GEMINI_API_KEY not set — /api/chat will return a "
                    "fallback message instead of a real AI response."
                )
        except ImportError:
            logger.warning("google-genai package not installed — run: pip install google-genai")
        except Exception as e:
            logger.error("Failed to initialize Gemini client: %s", e)
    return _gemini_client

def build_chat_system_prompt(report: dict, language: str) -> str:
    """Grounds the LLM in the specific crop report the farmer is asking
    about, so answers are specific to their diagnosis rather than generic."""
    crop = report.get("cropType") or "the crop"
    disease = report.get("diseaseName") or "No disease detected (crop appears healthy)"
    scientific = report.get("diseaseScientificName") or ""
    confidence = report.get("confidence", 0)
    health_score = report.get("healthScore", 0)
    severity = report.get("severity", "NONE")
    treatment = report.get("treatmentPlan") or "Not specified"
    rec_en = report.get("recommendationEn") or ""
    rec_hi = report.get("recommendationHi") or ""

    lang_instruction = (
        "Respond in simple, everyday Hindi (Devanagari script) that a farmer "
        "would actually use — avoid overly formal or technical Hindi."
        if language == "hi" else
        "Respond in clear, simple English."
    )

    return f"""You are KrishiMind's AI farm advisor. You are helping an Indian farmer \
understand a crop disease report that was just generated by a CNN model, and \
what precautions or treatment steps they should take.

CURRENT REPORT (this is what the farmer is asking about — ground every answer in it):
- Crop: {crop}
- Diagnosis: {disease}{f" ({scientific})" if scientific else ""}
- Model confidence: {confidence}%
- Health score: {health_score}/100
- Severity: {severity}
- Suggested treatment plan: {treatment}
- English recommendation on file: {rec_en}
- Hindi recommendation on file: {rec_hi}

GUIDELINES:
- Be practical and specific: exact dosages, application timing, and safety \
precautions (protective gear, re-entry intervals, avoiding wind drift) when \
discussing chemicals/pesticides/fungicides.
- Keep answers focused and concise — a busy farmer reading on a phone, not an essay.
- If the farmer asks something unrelated to this crop/report/farming in general, \
gently steer the conversation back.
- Don't invent facts about the report that weren't given above — if you don't \
know something, say so and suggest they consult a local agricultural extension officer.
- {lang_instruction}
"""

# ── Disease knowledge base ────────────────────────────────
DISEASE_DB = {
    "wheat": [
        {
            "name": "Wheat Yellow Rust",
            "scientific": "Puccinia striiformis",
            "severity": "SEVERE",
            "keywords": ["yellow", "stripe", "rust", "stripe rust"],
            "rec_en": "Apply Propiconazole 25% EC @ 1 ml/L of water. Avoid overhead irrigation for 5 days.",
            "rec_hi": "Propiconazole 25% EC @ 1 ml/L पानी में छिड़कें। 5 दिन तक ऊपर से सिंचाई न करें।",
            "treatment": "1. Spray systemic fungicide early morning.\n2. Repeat after 14 days if symptoms persist.\n3. Remove severely infected leaves."
        },
        {
            "name": "Wheat Leaf Blight",
            "scientific": "Alternaria triticina",
            "severity": "MODERATE",
            "keywords": ["blight", "brown", "spots"],
            "rec_en": "Use Mancozeb 75% WP @ 2 g/L. Ensure proper field drainage.",
            "rec_hi": "Mancozeb 75% WP @ 2g/L छिड़कें। खेत में पानी न रुके।",
            "treatment": "1. Apply contact fungicide.\n2. Improve air circulation.\n3. Avoid excess nitrogen."
        }
    ],
    "rice": [
        {
            "name": "Rice Blast",
            "scientific": "Magnaporthe oryzae",
            "severity": "CRITICAL",
            "keywords": ["blast", "neck", "lesion"],
            "rec_en": "Apply Tricyclazole 75% WP @ 0.6 g/L immediately. Avoid excess nitrogen.",
            "rec_hi": "तुरंत Tricyclazole 75% WP @ 0.6g/L छिड़कें। अधिक नाइट्रोजन न दें।",
            "treatment": "1. Drain field partially.\n2. Apply systemic fungicide.\n3. Repeat in 10 days."
        }
    ],
    "tomato": [
        {
            "name": "Tomato Late Blight",
            "scientific": "Phytophthora infestans",
            "severity": "SEVERE",
            "keywords": ["blight", "brown", "water-soaked"],
            "rec_en": "Apply Mancozeb 75% WP @ 2 g/L. Avoid wetting foliage during irrigation.",
            "rec_hi": "Mancozeb 75% WP @ 2g/L छिड़कें। पत्तों पर पानी न गिरे।",
            "treatment": "1. Remove infected plant parts.\n2. Apply preventive fungicide.\n3. Stake plants for air flow."
        }
    ],
    "cotton": [
        {
            "name": "Cotton Leaf Curl Virus",
            "scientific": "Cotton Leaf Curl Virus (CLCuV)",
            "severity": "CRITICAL",
            "keywords": ["curl", "virus", "yellowing"],
            "rec_en": "Spray Imidacloprid 17.8 SL @ 0.5 ml/L to control whitefly vector. Remove infected plants.",
            "rec_hi": "Imidacloprid 17.8 SL @ 0.5ml/L से सफेद मक्खी नियंत्रण करें। रोगी पौधे हटाएं।",
            "treatment": "1. Control whitefly with systemic insecticide.\n2. Remove and destroy infected plants.\n3. Use virus-resistant varieties next season."
        }
    ]
}

# ── Hindi Advisory RAG simulation ────────────────────────
ADVISORY_KB = {
    "irrigation": {
        "hi": "सिंचाई का सही समय सुबह या शाम है। मिट्टी की नमी 60-80% बनाए रखें। drip irrigation से पानी की बचत होती है।",
        "en": "Irrigate in morning or evening. Maintain soil moisture at 60-80%. Drip irrigation saves up to 40% water."
    },
    "fertilizer": {
        "hi": "NPK का अनुपात फसल के अनुसार बदलता है। गेहूं के लिए 120:60:40 kg/ha, धान के लिए 100:50:50 kg/ha उचित है।",
        "en": "NPK ratio varies by crop. For wheat: 120:60:40 kg/ha. For rice: 100:50:50 kg/ha."
    },
    "soil_ph": {
        "hi": "अधिकांश फसलों के लिए pH 6-7 उचित है। pH कम हो तो चूना डालें, ज़्यादा हो तो सल्फर का प्रयोग करें।",
        "en": "Most crops prefer pH 6-7. Add lime to raise pH, sulfur to lower it."
    },
    "pest": {
        "hi": "कीट नियंत्रण के लिए नीम आधारित कीटनाशक जैविक खेती में उत्तम है। रासायनिक कीटनाशक संयम से उपयोग करें।",
        "en": "Use neem-based pesticides for organic farming. Use chemical pesticides sparingly and follow safety guidelines."
    }
}

# ── Helper: simulate CNN inference ───────────────────────

def simulate_cnn_prediction(crop_type: str, image_path: str) -> dict:
    """
    Simulates CNN inference. Replace with actual model.predict() call
    once model weights are available.
    """
    import random
    rng = random.Random(hash(image_path + crop_type) % 1000)

    diseases = DISEASE_DB.get(crop_type.lower(), [])
    is_diseased = rng.random() > 0.35  # 65% chance of disease for demo

    if is_diseased and diseases:
        disease = rng.choice(diseases)
        confidence = round(rng.uniform(82.0, 97.5), 1)
        health_score = rng.randint(20, 55)
        return {
            "disease_detected": True,
            "disease_name": disease["name"],
            "disease_scientific_name": disease["scientific"],
            "confidence": confidence,
            "health_score": health_score,
            "severity": disease["severity"],
            "recommendation_en": disease["rec_en"],
            "recommendation_hi": disease["rec_hi"],
            "treatment_plan": disease["treatment"]
        }
    else:
        return {
            "disease_detected": False,
            "disease_name": None,
            "disease_scientific_name": None,
            "confidence": round(rng.uniform(93.0, 98.5), 1),
            "health_score": rng.randint(80, 98),
            "severity": "NONE",
            "recommendation_en": "Crop appears healthy. Continue regular monitoring.",
            "recommendation_hi": "फसल स्वस्थ दिखती है। नियमित निगरानी जारी रखें।",
            "treatment_plan": "No treatment required at this time."
        }

def real_cnn_prediction(model, image_path: str, crop_type: str) -> dict:
    """
    Actual CNN inference using the trained wheat_disease_model.keras.
    """
    import cv2

    class_names = get_class_names()

    # Read target size straight from the model instead of hardcoding it
    try:
        _, h, w, _ = model.input_shape
        target_size = (w or 224, h or 224)
    except Exception:
        target_size = (224, 224)

    img = cv2.imread(image_path)
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    img = cv2.resize(img, target_size)
    img = img.astype("float32") / 255.0  # must match the training-time rescaling
    img = np.expand_dims(img, axis=0)

    # This model has TWO output heads — a 4-way softmax ("class_output") and a
    # 4-value linear regression head ("reg_output") — instead of the old
    # single-output model. Keras returns a list of arrays, one per output, in
    # the order the outputs were defined when the model was built.
    raw_preds = model.predict(img, verbose=0)
    if isinstance(raw_preds, (list, tuple)):
        class_probs = raw_preds[0][0]
        reg_values = raw_preds[1][0] if len(raw_preds) > 1 else None
    else:
        class_probs = raw_preds[0]
        reg_values = None

    top_idx = int(np.argmax(class_probs))
    confidence = float(class_probs[top_idx]) * 100
    predicted_class = class_names[top_idx] if top_idx < len(class_names) else "Unknown"
    # TODO(Madhav): reg_output's meaning (per-class severity score? health
    # regression?) isn't recorded in the model file itself. Once you confirm
    # what it represents, wire reg_values[top_idx] into health_score/severity
    # below instead of the current keyword-matched DISEASE_DB values.

    # ── Known limitation ──────────────────────────────────
    # This model was trained with only one class in class_indices.json,
    # so it cannot actually tell diseases apart yet — every prediction
    # will land on the same class with ~100% confidence. We surface that
    # honestly instead of pretending it's a real diagnosis.
    if len(class_names) <= 1:
        return {
            "disease_detected": False,
            "disease_name": None,
            "disease_scientific_name": None,
            "confidence": round(confidence, 1),
            "health_score": 50,
            "severity": "NONE",
            "recommendation_en": (
                "The model is connected and running, but it was trained with only "
                "one class ('%s') and can't yet distinguish between diseases. "
                "Retrain it with one labeled subfolder per disease "
                "(e.g. Healthy/, Yellow_Rust/, Leaf_Blight/) to get real predictions."
                % (class_names[0] if class_names else "unknown")
            ),
            "recommendation_hi": (
                "मॉडल जुड़ा हुआ है और चल रहा है, लेकिन इसे केवल एक क्लास के साथ प्रशिक्षित "
                "किया गया था इसलिए यह अभी बीमारियों में फर्क नहीं बता सकता। हर बीमारी के लिए "
                "अलग फोल्डर के साथ दोबारा ट्रेन करें।"
            ),
            "treatment_plan": "N/A — model needs retraining with multiple disease classes first.",
            "model_status": "needs_retraining",
        }

    predicted_lower = predicted_class.lower()
    is_healthy = "healthy" in predicted_lower

    diseases = DISEASE_DB.get(crop_type.lower(), [])
    matched = next(
        (d for d in diseases if any(kw in predicted_lower for kw in d["keywords"])),
        None
    )

    if is_healthy or matched is None:
        return {
            "disease_detected": False,
            "disease_name": None if is_healthy else predicted_class,
            "disease_scientific_name": None,
            "confidence": round(confidence, 1),
            "health_score": 90 if is_healthy else 60,
            "severity": "NONE",
            "recommendation_en": "Crop is healthy. Continue monitoring." if is_healthy else
                f"Model predicted '{predicted_class}', which isn't in the local disease knowledge base yet.",
            "recommendation_hi": "फसल स्वस्थ है। निगरानी जारी रखें।" if is_healthy else
                f"मॉडल ने '{predicted_class}' का अनुमान लगाया, जो अभी ज्ञानकोश में नहीं है।",
            "treatment_plan": "No treatment required." if is_healthy else "Add this class to DISEASE_DB with recommendations."
        }

    return {
        "disease_detected": True,
        "disease_name": matched["name"],
        "disease_scientific_name": matched["scientific"],
        "confidence": round(confidence, 1),
        "health_score": max(10, 100 - int(confidence)),
        "severity": matched["severity"],
        "recommendation_en": matched["rec_en"],
        "recommendation_hi": matched["rec_hi"],
        "treatment_plan": matched["treatment"]
    }

# ── Routes ───────────────────────────────────────────────

@app.route("/health", methods=["GET"])
def health():
    model = get_cnn_model()
    classes = get_class_names() if model else []
    return jsonify({
        "status": "UP",
        "service": "KrishiMind ML Service",
        "model_loaded": model is not None,
        "mode": "real" if model else "simulation",
        "num_classes": len(classes),
        "class_names": classes,
        "needs_retraining": model is not None and len(classes) <= 1,
        "chat_configured": os.environ.get("GEMINI_API_KEY") is not None,
    })

@app.route("/api/predict", methods=["POST"])
def predict():
    """
    CNN crop disease prediction endpoint.
    Called by Spring Boot MLService via WebClient.
    """
    start = time.time()
    data = request.get_json()

    if not data:
        raise BadRequest("JSON body required")

    image_path = data.get("image_path", "")
    crop_type  = data.get("crop_type", "wheat")

    model = get_cnn_model()

    if model and os.path.exists(image_path):
        logger.info("Running real CNN inference for %s", crop_type)
        result = real_cnn_prediction(model, image_path, crop_type)
    else:
        logger.info("Simulation mode for %s (model=%s)", crop_type, model is not None)
        result = simulate_cnn_prediction(crop_type, image_path)

    processing_time_ms = round((time.time() - start) * 1000, 1)

    logger.info("Prediction: disease=%s conf=%.1f%%", result.get("disease_name"), result.get("confidence", 0))

    # Spring Boot's MLPredictionResponse DTO uses camelCase field names —
    # translate here so WebClient actually deserializes these values
    # instead of silently leaving them null/default.
    camel_result = {
        "diseaseDetected": result.get("disease_detected", False),
        "diseaseName": result.get("disease_name"),
        "diseaseScientificName": result.get("disease_scientific_name"),
        "confidence": result.get("confidence", 0),
        "healthScore": result.get("health_score", 0),
        "severity": result.get("severity", "NONE"),
        "recommendationEn": result.get("recommendation_en"),
        "recommendationHi": result.get("recommendation_hi"),
        "treatmentPlan": result.get("treatment_plan"),
        "processingTimeMs": processing_time_ms,
        "cropType": crop_type,
        "modelStatus": result.get("model_status", "ok"),
    }
    return jsonify(camel_result)

@app.route("/api/chat", methods=["POST"])
def chat():
    """
    Report-grounded AI chat. The farmer asks follow-up questions about a
    specific crop disease report; Gemini answers using that report as
    context, plus the running conversation history.
    Called by Spring Boot's MLService.chatAboutReport() -> CropController's
    /api/crops/{reportId}/chat, which already handles auth + ownership
    checks before it ever gets here.
    """
    start = time.time()
    data = request.get_json()

    if not data:
        raise BadRequest("JSON body required")

    message = (data.get("message") or "").strip()
    if not message:
        raise BadRequest("message is required")

    report = data.get("report", {}) or {}
    history = data.get("history", []) or []
    language = data.get("language", "en")

    client = get_gemini_client()

    if client is None:
        # No API key configured (or package missing) — fail gracefully
        # instead of a 500, so the farmer sees a clear message instead of a
        # broken chat box.
        fallback = (
            "AI चैट अभी सेट अप नहीं है (GEMINI_API_KEY missing)। "
            "कृपया रिपोर्ट में दिया गया उपचार सुझाव देखें।"
            if language == "hi" else
            "AI chat isn't configured yet (GEMINI_API_KEY missing on the "
            "server). Please refer to the treatment plan in your report for now."
        )
        return jsonify({
            "reply": fallback,
            "source": "NOT_CONFIGURED",
            "language": language,
        })

    system_prompt = build_chat_system_prompt(report, language)

    # Gemini uses "user" / "model" roles (not "assistant"), and each turn is
    # {"role": ..., "parts": [{"text": ...}]} instead of Anthropic's flat
    # {"role": ..., "content": "..."}.
    from google.genai import types

    contents = []
    for turn in history:
        role = turn.get("role")
        content = turn.get("content")
        if role == "user" and content:
            contents.append(types.Content(role="user", parts=[types.Part(text=content)]))
        elif role == "assistant" and content:
            contents.append(types.Content(role="model", parts=[types.Part(text=content)]))
    contents.append(types.Content(role="user", parts=[types.Part(text=message)]))

    try:
        response = client.models.generate_content(
            model=CHAT_MODEL,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system_prompt,
                max_output_tokens=600,
            ),
        )
        reply_text = (response.text or "").strip()

        logger.info(
            "Chat reply generated (%.0fms, model=%s)",
            (time.time() - start) * 1000, CHAT_MODEL
        )
        return jsonify({
            "reply": reply_text or "…",
            "source": "GEMINI",
            "language": language,
        })
    except Exception as e:
        logger.error("Gemini chat call failed: %s", e)
        fallback = (
            "अभी जवाब देने में समस्या हो रही है। कृपया थोड़ी देर बाद पुनः प्रयास करें।"
            if language == "hi" else
            "Having trouble responding right now. Please try again shortly."
        )
        return jsonify({
            "reply": fallback,
            "source": "ERROR_FALLBACK",
            "language": language,
        })

@app.route("/api/advisory", methods=["POST"])
def advisory():
    """
    Hindi / English RAG-based advisory.
    """
    start = time.time()
    data = request.get_json()
    question = data.get("question", "").lower()
    lang = data.get("language", "hi")

    # Simple keyword matching (replace with real RAG/LLM)
    matched_key = None
    for key in ADVISORY_KB:
        if key in question:
            matched_key = key
            break

    if matched_key:
        answer = ADVISORY_KB[matched_key].get(lang, ADVISORY_KB[matched_key]["en"])
        source = "LOCAL_RAG"
    else:
        answer = (
            "आपके सवाल का जवाब हमारे ज्ञानकोश में नहीं मिला। कृपया अधिक विस्तार से पूछें।"
            if lang == "hi"
            else "Answer not found in local knowledge base. Please rephrase your question."
        )
        source = "CACHED"

    return jsonify({
        "answer": answer,
        "source": source,
        "language": lang,
        "response_time_ms": round((time.time() - start) * 1000, 1)
    })

@app.route("/api/soil-analysis", methods=["POST"])
def soil_analysis():
    """
    LSTM-based soil trend prediction.
    """
    data = request.get_json()
    moisture_readings = data.get("moisture_readings", [])
    nitrogen = data.get("nitrogen", 40)

    # Simulated LSTM output
    trend = "stable"
    alert = None

    if moisture_readings:
        avg = sum(moisture_readings) / len(moisture_readings)
        if avg < 35:
            trend = "declining"
            alert = "मिट्टी सूख रही है — अगले 24 घंटे में सिंचाई करें।" if len(moisture_readings) > 0 else None
        elif avg > 78:
            trend = "waterlogged"
            alert = "जल भराव का खतरा — drainage सुधारें।"

    nitrogen_status = "low" if nitrogen < 30 else "optimal" if nitrogen < 70 else "high"

    return jsonify({
        "moisture_trend": trend,
        "nitrogen_status": nitrogen_status,
        "alert": alert,
        "next_irrigation_in_hours": 24 if trend == "declining" else 72,
        "fertilizer_recommendation": (
            "यूरिया @ 50 kg/ha डालें" if nitrogen_status == "low" else "No additional nitrogen needed"
        )
    })

@app.errorhandler(BadRequest)
def handle_bad_request(e):
    return jsonify({"error": str(e), "success": False}), 400

@app.errorhandler(500)
def handle_server_error(e):
    logger.error("Internal error: %s", str(e))
    return jsonify({"error": "Internal ML service error", "success": False}), 500

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    logger.info("KrishiMind ML Service starting on port %d", port)
    app.run(host="0.0.0.0", port=port, debug=debug)
