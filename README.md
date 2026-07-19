# 🌱 KrishiMind Pro — खेत का AI दोस्त

**AI-Powered Crop Health & Farmer Advisory Platform**

CNN-based crop disease detection • Hindi/English AI advisory chat • Real-time IoT soil monitoring dashboard

> **Snapdragon Multiverse Hackathon | Noida 2025**
> Team InnoForge • NIET, Greater Noida

---

## 📌 Overview

KrishiMind Pro helps farmers catch crop problems early and understand what to do about them — in their own language. A farmer scans a crop image, the platform detects disease using a trained CNN model, and a bilingual (Hindi/English) AI advisory chat answers follow-up questions about the diagnosis, irrigation, fertilizer, soil health, and pest control. A live dashboard shows real-time soil moisture, temperature, and sensor trends fed from Arduino IoT hardware.

The system combines:
- **CNN-based crop disease detection** from field images
- **Hindi/English AI advisory chat** — a fast local knowledge base for common topics (irrigation, fertilizer, soil pH, pest control), with a **Gemini LLM fallback** for anything outside that scope
- **Report-grounded chat** — ask follow-up questions about a specific crop disease report, answered by Gemini using that report as context
- **Real-time IoT sensor dashboard** — live soil moisture/temperature via Spring WebSocket, updated from Arduino sensor readings
- **JWT-based auth** for farmer/agronomist accounts

---

## 📸 Screenshots

|                        Home                        | Dashboard |
|:--------------------------------------------------:|:---:|
| ![frontend/Screenshots/Home](screenshots/home.png) | ![frontend/Screenshots/Dashboard](screenshots/dashboard.png) |

| AI Advisory Chatbot | Crop Disease Prediction |
|:---:|:---:|
| ![frontend/Screenshots/Chatbot](screenshots/chatbot.png) | ![frontend/Screenshots/Prediction](screenshots/prediction.png) |

---

## 🏗️ Architecture

```
📱 Browser (Dashboard / Scan / Advisory Chat)
     │  HTTP + WebSocket
     ▼
💻 Spring Boot Backend (port 8080)
     │  JWT Auth • Spring Security • Spring Data MongoDB • WebSocket (STOMP)
     │
     ├──► 🐍 Flask ML Microservice (port 5000)
     │         ├── CNN (Keras/TensorFlow) — crop disease detection
     │         ├── Local KB — instant Hindi/English answers for
     │         │            irrigation, fertilizer, soil pH, pest control
     │         └── Gemini LLM — report-grounded chat (/api/chat) +
     │                          fallback for advisory questions outside
     │                          the local KB (/api/advisory)
     │
     └──► 🍃 MongoDB Atlas — users, sensor readings, crop reports
     
🔌 Arduino (sensor node) ──► POST /api/sensors every ~30s ──► WebSocket ──► Dashboard
```

---

## 🚀 Quick Start

### Prerequisites
- Java 17+, Maven 3.8+
- Python 3.11+
- A MongoDB Atlas cluster (free M0 tier works)
- A Gemini API key (free tier available at [aistudio.google.com/apikey](https://aistudio.google.com/apikey))

### 1. Database Setup
Create a free cluster at https://www.mongodb.com/cloud/atlas, add your IP to the Network Access list (or allow access from anywhere for local dev), create a database user, then grab the connection string from **Connect → Drivers**. It looks like:
```
mongodb+srv://<username>:<password>@<cluster-name>.xxxxx.mongodb.net/krishimind_db?retryWrites=true&w=majority
```
The `krishimind_db` database and its collections are created automatically the first time the app writes to them — no manual schema setup needed.

### 2. Spring Boot Backend
```bash
cd backend
```
Set `MONGODB_URI` and `JWT_SECRET` as environment variables — **do not hardcode them in `application.properties`**, it reads them via `${MONGODB_URI}` / `${JWT_SECRET}`.

- **IntelliJ:** Run → Edit Configurations → Environment variables → add both keys
- **PowerShell:**
  ```powershell
  $env:MONGODB_URI="mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/krishimind_db?retryWrites=true&w=majority"
  $env:JWT_SECRET="a-long-random-secret-string"
  ```
- **macOS/Linux:**
  ```bash
  export MONGODB_URI="mongodb+srv://user:pass@cluster0.xxxxx.mongodb.net/krishimind_db?retryWrites=true&w=majority"
  export JWT_SECRET="a-long-random-secret-string"
  ```

```bash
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
cp .env.example .env        # then edit .env and paste in your real GEMINI_API_KEY
python app.py
# ML service starts at http://localhost:5000
```

**Gemini-powered features:**
- `/api/chat` — report-grounded chat on the scan results page, answers questions about a specific crop diagnosis
- `/api/advisory` — Hindi/English advisory chat; answers `irrigation`, `fertilizer`, `soil_ph`, and `pest` questions (plus their Hindi synonyms like सिंचाई, खाद, मिट्टी, कीट) instantly from a local knowledge base, and falls back to Gemini for anything else

Without `GEMINI_API_KEY` set, both routes still respond — just with a "not configured" fallback message instead of a real answer, so the feature won't look broken, it'll just stay generic.

**Your trained model is wired in** at `ml-service/models/wheat_disease_model.keras`, loaded automatically on first prediction request. `models/class_indices.json` maps the model's output index to a disease name.

> ⚠️ **Current limitation:** `class_indices.json` only has one class (`"Wheat Disease Dataset": 0`), meaning the model was trained on a single folder instead of one subfolder per disease. It loads and runs fine, but every prediction lands on that same class — it can't yet tell diseases apart. `/api/predict` honestly reports `modelStatus: "needs_retraining"` until retrained with separate folders, e.g.:
> ```
> dataset/
>   Healthy/
>   Yellow_Rust/
>   Leaf_Blight/
>   ...
> ```
> and `class_indices.json` re-exported from `train_generator.class_indices`.

> **Model file not in this repo:** `wheat_disease_model.keras` (~159 MB) exceeds GitHub's 100 MB file limit and isn't tracked in Git. The lightweight `.tflite` version is included. To use the `.keras` model, place it in `ml-service/models/` locally, or switch `CNN_MODEL_PATH` to the `.tflite` version and swap `load_model()` for the `tf.lite.Interpreter` API in `get_cnn_model()`/`real_cnn_prediction()`.

### 4. Frontend
```bash
cd frontend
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
| POST | `/api/crops/{reportId}/chat` | Report-grounded AI chat (Gemini) |
| GET | `/api/crops/history` | Crop report history |
| GET | `/api/crops/recent` | Last 5 reports |

### Advisory
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/advisory` | Hindi/English advisory chat (local KB + Gemini fallback) |
| GET | `/api/advisory/history` | Advisory chat history |
| GET | `/api/advisory/recent` | Recent advisory questions |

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

# Advisory question
curl -X POST http://localhost:5000/api/advisory \
  -H "Content-Type: application/json" \
  -d '{"question":"सिंचाई कब करें","language":"hi"}'
```

---

## 🗂️ Project Structure

```
krishimind/
├── frontend/
│   ├── index.html, dashboard.html, scan.html, login.html, register.html, ...
│   ├── css/style.css
│   └── js/  (main.js, auth.js, dashboard.js, scan.js, advisory.js)
├── backend/
│   ├── pom.xml
│   └── src/main/java/com/krishimind/
│       ├── KrishiMindApplication.java
│       ├── config/         (SecurityConfig, JwtUtil, JwtAuthFilter, WebSocketConfig)
│       ├── controller/     (AuthController, SensorController, CropController, AdvisoryController)
│       ├── model/          (User, SensorData, CropReport, Advisory)
│       ├── repository/     (4 MongoDB repositories)
│       ├── service/        (AuthService, SensorService, MLService, AdvisoryService)
│       ├── dto/            (ApiResponse, AuthDTOs, SensorDTO)
│       └── exception/      (GlobalExceptionHandler, KrishiMindException)
└── ml-service/
    ├── app.py               ← Flask ML server (CNN + advisory + Gemini chat)
    ├── requirements.txt
    ├── .env.example
    └── models/
        ├── wheat_disease_model.tflite   (tracked in repo)
        ├── wheat_disease_model.keras    (not tracked — see note above)
        └── class_indices.json
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Spring Boot 3.2 • Java 17 • Maven |
| Security | Spring Security • JWT (jjwt 0.12) |
| Database | MongoDB Atlas • Spring Data MongoDB |
| Real-time | Spring WebSocket • STOMP |
| ML Service | Python 3.11 • Flask 3 • TensorFlow/Keras |
| CV | OpenCV • CNN (crop disease classification) |
| Advisory / NLP | Local Hindi/English knowledge base + Gemini LLM fallback |
| IoT | Arduino (sensor node) • HTTP REST |
| Frontend | HTML5 • CSS3 • Vanilla JS • Chart.js |
| Docs | SpringDoc OpenAPI (Swagger UI) |

---

## 🗺️ Roadmap / Vision

Beyond the current implementation, KrishiMind Pro is designed to scale into a **panchayat-owned, community infrastructure model** for smallholder farmers who can't afford their own drones or sensor networks:

- **Drone-based field surveys** — geotagged aerial imagery issued and scheduled at the village panchayat level, so any farmer can request a survey without owning equipment
- **GPS-mapped defect detection** — every disease/defect flagged by the CNN model linked back to its exact field coordinates, building a season-over-season health record
- **Denser IoT soil network** — capacitive soil moisture sensors on ESP32/Arduino nodes deployed across a field, correlated with image-based defect maps for ground-truth cross-checking
- **SMS delivery** — native-language alerts sent directly to a farmer's registered phone number, so no smartphone, app, or literacy is required to receive a report
- **Multi-season historical trends** — panchayat-level dashboard tracking field health across years, not just the current season

**Why panchayat-owned:** shared drones/sensors remove the cost burden from individual farmers, SMS delivery removes the smartphone/literacy barrier, and it mirrors existing rural infrastructure schemes for easier government rollout.

### Status
- [x] Core platform: auth, sensor dashboard, CNN disease detection, Hindi/English advisory chat, report-grounded Gemini chat
- [ ] Drone image ingestion pipeline
- [ ] GPS-based defect mapping
- [ ] Denser soil sensor network (multi-node)
- [ ] SMS/notification delivery system
- [ ] Panchayat-level multi-farmer dashboard

---

## 👩‍💻 Team InnoForge

| Name | Role |
|------|------|
| Priyanka Sharma | Backend Lead (Spring Boot + Java) |
| Akash Varshney | ML / AI (TensorFlow + Flask) |
| Madhav Goel | IoT (Arduino) |
| Riya Soni | Frontend |
| Pakhi Garg | Documentation |

**College:** NIET, Greater Noida
**Hackathon:** Snapdragon Multiverse Hackathon — Noida 2025

---

## 📄 License
MIT License — Open source for hackathon evaluation.