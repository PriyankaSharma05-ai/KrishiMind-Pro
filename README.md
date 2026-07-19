# 🌱 KrishiMind Pro — खेत का AI दोस्त

> **Snapdragon Multiverse Hackathon | Noida 2025**  
> Team InnoForge • NIET, Greater Noida

A production-grade, multi-device AI platform for smart crop monitoring and farmer advisory — distributed across Arduino IoT, Mobile, Snapdragon X AI PC, and Qualcomm AI Cloud 100.

---

## 🏗️ Architecture

```
📱 Mobile App
     │  (crop image + farmer query)
     ▼
🔌 Arduino UNO Q  ──────────────────────────────────────┐
     │  (sensor data via REST every 30s)               │
     ▼                                                  ▼
💻 Spring Boot Server (Snapdragon X AI PC)  ←── WebSocket → 📱 Dashboard
     │  JWT Auth • Spring Security • JPA • WebSocket    │
     │                                                  │
     ├──► 🐍 Flask ML Microservice                      │
     │         ├── CNN (TensorFlow) — Disease Detection  │
     │         ├── LSTM — Soil Trend Forecast            │
     │         └── RAG Engine — Hindi Advisory           │
     │                                                   │
     └──► ☁️ Qualcomm AI Cloud 100                      │
               ├── LLM Inference                        │
               └── Historical Data Sync ────────────────┘
```

---

## 🚀 Quick Start

### Prerequisites
- Java 17+, Maven 3.8+
- Python 3.11+
- A MongoDB Atlas cluster (free M0 tier works)
- Node.js 18+ (for frontend dev server)

### 1. Database Setup
Create a free cluster at https://www.mongodb.com/cloud/atlas, add your IP to
the Network Access list (or allow access from anywhere for local dev), create
a database user, then grab the connection string from
**Connect → Drivers**. It looks like:
```
mongodb+srv://<username>:<password>@<cluster-name>.xxxxx.mongodb.net/krishimind_db?retryWrites=true&w=majority
```
The `krishimind_db` database and its collections are created automatically
the first time the app writes to them — no manual schema setup needed.

### 2. Spring Boot Backend
```bash
cd backend
# Set your Atlas connection string as an environment variable (do NOT hardcode
# it in application.properties)
# PowerShell:
#   $env:MONGODB_URI="mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/krishimind_db?retryWrites=true&w=majority"
# macOS/Linux:
#   export MONGODB_URI="mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/krishimind_db?retryWrites=true&w=majority"
mvn clean install
mvn spring-boot:run
# Server starts at http://localhost:8080
# Swagger UI: http://localhost:8080/swagger-ui.html
```

### 3. Flask ML Service
```bash
cd ml-service
python -m venv venv
source venv/bin/activate    # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env .env        # then edit .env and paste in your real GEMINI_API_KEY
python app.py
# ML service starts at http://localhost:5000
# Health check: http://localhost:5000/health
# /health also returns "chat_configured": true/false so you can confirm the
# key was picked up correctly.
```

**AI Advisory / report chat (Gemini):** the "Ask the AI About This Report" chat
on the scan results page is powered by Gemini and needs `GEMINI_API_KEY` set in
`ml-service/.env` (see `ml-service/.env.example`). Without it, `/api/chat`
still responds — just with a "not configured" fallback message instead of a
real answer — so the feature won't look broken, it'll just stay generic.

**Your trained model is already wired in** at `ml-service/models/wheat_disease_model.keras`,
loaded automatically on first prediction request. `models/class_indices.json` maps the
model's output index to a disease name.

Check `GET /health` after starting — it reports `model_loaded`, `num_classes`, and
`needs_retraining`.

> ⚠️ **Current limitation:** `class_indices.json` only has one class
> (`"Wheat Disease Dataset": 0`), which means the model was trained on a single
> folder instead of one subfolder per disease. It loads and runs fine, but every
> prediction will land on that same class — it can't yet tell diseases apart.
> `/api/predict` will honestly report `modelStatus: "needs_retraining"` until you
> retrain with separate folders, e.g.:
> ```
> dataset/
>   Healthy/
>   Yellow_Rust/
>   Leaf_Blight/
>   ...
> ```
> and re-export `class_indices.json` from `train_generator.class_indices`.
>
> To switch to the `.tflite` version instead, set `CNN_MODEL_PATH` to
> `models/wheat_disease_model.tflite` and swap `load_model()` for the
> `tf.lite.Interpreter` API in `get_cnn_model()`/`real_cnn_prediction()`.

### 4. Frontend
```bash
cd frontend
# Open index.html directly in browser, OR
python -m http.server 3000
# Visit http://localhost:3000
```

---

## 📡 API Reference

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register farmer/agronomist |
| POST | `/api/auth/login` | Login, get JWT token |

### Sensor Data
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/sensors` | Post Arduino reading |
| GET | `/api/sensors/latest` | Latest sensor reading |
| GET | `/api/sensors/history?page=0&size=20` | Paginated history |
| GET | `/api/sensors/weekly-trend` | 7-day moisture trend |

### Crop Analysis
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/crops/analyze` | CNN disease detection (multipart) |
| GET | `/api/crops/history` | Crop report history |
| GET | `/api/crops/recent` | Last 5 reports |

### Sample cURL
```bash
# Register
curl -X POST http://localhost:8080/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"fullName":"Ram Singh","email":"ram@farm.in","password":"farm@1234","state":"UP","role":"FARMER"}'

# Login
curl -X POST http://localhost:8080/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"ram@farm.in","password":"farm@1234"}'

# Post sensor data (use token from login)
curl -X POST http://localhost:8080/api/sensors \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{"soilMoisture":68.5,"temperature":32.4,"soilPH":6.8,"nitrogen":42,"phosphorus":18,"potassium":31,"fieldName":"Wheat Field A","deviceId":"ARD-001"}'

# Detect crop disease
curl -X POST http://localhost:8080/api/crops/analyze \
  -H "Authorization: Bearer <TOKEN>" \
  -F "cropType=wheat" \
  -F "fieldName=Wheat Field A" \
  -F "image=@/path/to/crop.jpg"
```

---

## 🗂️ Project Structure

```
krishimind-pro/
├── frontend/
│   └── index.html               ← Full landing page (HTML/CSS/JS)
├── backend/
│   ├── pom.xml
│   └── src/main/java/com/krishimind/
│       ├── KrishiMindApplication.java
│       ├── config/
│       │   ├── SecurityConfig.java
│       │   ├── JwtUtil.java
│       │   ├── JwtAuthFilter.java
│       │   └── WebSocketConfig.java
│       ├── controller/
│       │   ├── AuthController.java
│       │   ├── SensorController.java
│       │   └── CropController.java
│       ├── model/
│       │   ├── User.java
│       │   ├── SensorData.java
│       │   ├── CropReport.java
│       │   └── Advisory.java
│       ├── repository/ (4 JPA repos)
│       ├── service/
│       │   ├── AuthService.java
│       │   ├── SensorService.java
│       │   └── MLService.java
│       ├── dto/
│       │   ├── ApiResponse.java
│       │   ├── AuthDTOs.java
│       │   └── SensorDTO.java
│       └── exception/
│           ├── GlobalExceptionHandler.java
│           └── KrishiMindException.java
└── ml-service/
    ├── app.py                   ← Flask ML server
    └── requirements.txt
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Spring Boot 3.2 • Java 17 • Maven |
| Security | Spring Security • JWT (jjwt 0.12) |
| Database | MongoDB Atlas • Spring Data MongoDB |
| Real-time | Spring WebSocket • STOMP |
| ML Service | Python 3.11 • Flask 3 • TensorFlow 2.16 |
| CV | OpenCV • Keras CNN |
| NLP | RAG Pipeline • LLM (Qualcomm Cloud) |
| IoT | Arduino UNO Q • HTTP REST |
| Frontend | HTML5 • CSS3 • Vanilla JS • Chart.js |
| Docs | SpringDoc OpenAPI (Swagger UI) |

---

## 👩‍💻 Team InnoForge

| Name | Role |
|------|------|
| Priyanka Sharma | Backend Lead (Spring Boot + Java) |
| [Member 2] | ML / AI (TensorFlow + Flask) |
| [Member 3] | IoT (Arduino) + Frontend |

**College:** NIET, Greater Noida  
**Hackathon:** Snapdragon Multiverse Hackathon — Noida 2025

---

## 📄 License
MIT License — Open source for hackathon evaluation.
