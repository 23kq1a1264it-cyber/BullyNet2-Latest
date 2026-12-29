
# 🛡️ BullyNet 2.0
### Generative AI-Driven Cyberbullying Detection System

BullyNet 2.0 is an AI-powered cyberbullying detection platform designed to identify, analyze, and classify harmful online messages across digital communication platforms. It aims to promote safer online interactions through AI-based text analysis and risk assessment.

## 🚀 Key Features

- **Automatic Text Detection** – Detects and analyzes user-submitted text.
- **AI-Based Cyberbullying Detection** – Identifies potentially harmful online content.
- **Risk Classification** – Classifies messages into four categories:
  - Safe
  - Offensive
  - Cyberbullying
  - Severe Cyberbullying
- **Risk Score** – Provides a risk score for analyzed messages.
- **Confidence Score** – Displays the model's prediction confidence.
- **AI-Generated Explanations** – Provides insights into detected harmful content.
- **Recommendations** – Offers suggestions for safer online communication.
- **Secure Authentication** – Supports user authentication using JWT.
- **Admin Dashboard** – Provides an interface for monitoring system activity.
- **Message History** – Maintains records of previous analyses.
- **Reporting System** – Supports reporting and reviewing harmful content.
- **Chrome Extension** – Browser-based text detection integration.
- **Mobile Application** – Mobile access through React Native and Expo.

## 🧰 Technology Stack

| Component | Technologies |
|---|---|
| Backend | Python, Flask |
| Frontend | React.js, JavaScript, TypeScript |
| AI / Machine Learning | Hugging Face, Toxic-BERT |
| Database | SQLite / PostgreSQL (depending on configuration) |
| Authentication | Flask-JWT-Extended, JWT |
| Mobile Application | React Native, Expo |
| Browser Extension | JavaScript, Chrome Extension APIs |
| API Integration | REST APIs |
| Development Tools | Git, GitHub, VS Code |

## 📁 Project Structure

```text
BullyNet2-Latest/
│
├── backend/
│   ├── app/
│   ├── config.py
│   ├── requirements.txt
│   └── app.py
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── package-lock.json
│
├── chrome-extension/
│   ├── manifest.json
│   ├── background.js
│   ├── content.js
│   └── popup/
│
├── mobile/
│   ├── src/
│   ├── app.json
│   └── package.json
│
├── .gitignore
├── README.md
└── requirements.txt
```

*Note: The structure above is a high-level overview. Actual filenames and folders may vary.*

## ⚙️ Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/23kq1a1264it-cyber/BullyNet2-Latest.git
cd BullyNet2-Latest
```

### 2. Backend Setup

```bash
cd backend
python -m venv venv
```

Activate the virtual environment:

**macOS / Linux**
```bash
source venv/bin/activate
```

**Windows**
```bash
venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables and start the Flask application using the project's configured entry point.

For example, if `app.py` is the entry point:

```bash
python app.py
```

### 3. Frontend Setup

Open a new terminal:

```bash
cd frontend
npm install
npm run dev
```

### 4. Mobile Application Setup

Open another terminal:

```bash
cd mobile
npm install
npx expo start
```

### 5. Chrome Extension Setup

1. Open Google Chrome.
2. Navigate to `chrome://extensions/`.
3. Enable Developer mode.
4. Select Load unpacked.
5. Choose the `chrome-extension` folder.

*Make sure the extension's configuration and backend API URL are set correctly.*

## 🧠 How It Works

1. The user submits or encounters a text message.
2. The application sends the text for AI-based analysis.
3. The detection model evaluates potentially harmful language.
4. The system assigns a risk category and score.
5. The application presents the analysis result and available recommendations.
6. Analysis history and reporting features help users review previous results.

## 🎯 Project Objective

The primary objective of BullyNet 2.0 is to promote safer digital communication by detecting cyberbullying and harmful online content. The platform combines machine learning, web technologies, and mobile integration to provide risk assessment and meaningful insights.

## 🔐 Security

- JWT-based authentication.
- Protected application routes.
- Environment-based configuration for sensitive values.
- API-based communication between application components.

## 🔮 Future Enhancements

- Support for additional regional languages.
- Improved contextual and multilingual detection.
- Real-time moderation capabilities.
- Enhanced AI explanations.
- Additional social media platform integrations.
- Improved mobile application features.

## 👨‍💻 Developer

**Maruthi Venkatesh Yadavalli**

B.Tech – Information Technology

Project: **BullyNet 2.0**

## 📌 Academic Disclaimer

This project is developed for academic and educational purposes. AI-based predictions may not always be accurate. Detection results should be reviewed carefully and should not be treated as definitive judgments.

---

⭐ If you find this project interesting, consider giving the repository a star!
