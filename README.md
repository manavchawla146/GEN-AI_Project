# Pettry — Full Stack Documentation
"Pettry" is a AI-Powered full-stack e-commerce application with A  dedicated robust pet product shop owner Dashboard

# Table of Contents
- [Running the User Panel](#running-the-user-panel)
- [Features — User Panel](#features--user-panel)
- [Running the Admin Panel](#running-the-admin-panel)
- [Features — Admin Panel](#features--admin-panel)
- [Running the Backend](#running-the-backend)
- [Running the Assistant Proxy](#running-the-assistant-proxy)
- [MailHog Setup](#mailhog-setup)
- [Environment Variables](#environment-variables)
- [System Overview](#system-overview)
- [High-Level Architecture](#high-level-architecture)
- [System Architecture Diagram](#system-architecture-diagram)
- [Tech Stack](#tech-stack)
- [Folder Structure](#folder-structure)
- [How All Systems Work Together](#how-all-systems-work-together)
- [Troubleshooting](#troubleshooting)

# Running the User Panel

The User Panel is the customer-facing UI of Pettry.

Prerequisites:
- Python 3.10+
- Node.js and npm
- MailHog installed
- Backend running
- Assistant Proxy running

Steps to Start — User Panel:

1. Open a new terminal.

2. Navigate to user frontend:
```
cd user-frontend
```

3. Start the user frontend:
```
npx serve
```

4. Access User Panel:
```
http://localhost:3000
```

# Features — User Panel

- Browse products
- View product details
- Add items to cart
- Checkout flow
- Pet Profiles (add, view, update)
- AI Assistant:
  - Product recommendations
  - Smart chat
  - Pet care suggestions
  - Photo-based pet breed detection
- Order tracking
- Login/Signup
- Google OAuth login

# Running the Admin Panel

The Admin Panel is used for store management.

Steps to Start — Admin Panel:

1. Open a separate terminal.

2. Navigate to admin frontend:
```
cd admin-frontend
```

3. Install dependencies (first time only):
```
npm install
```

4. Start admin frontend:
```
npm run dev
```

5. Access Admin Panel:
```
http://localhost:5173
```

Default Admin Login Credentials:
```
Email: admin@dummy.com
Password: pettry
```

# Features — Admin Panel

- Product Management (Add, Edit, Delete)
- Category Management
- Order Management
- User Management
- Pet Profiles Overview
- Dashboard summary
- Image uploads

# Running the Backend

1. Navigate to backend:
```
cd backend
```

2. Create and activate virtual environment:

macOS / Linux:
```
python3 -m venv venv
source venv/bin/activate
```

Windows:
```
python -m venv venv
.\venv\Scripts\activate.bat
```

3. Install dependencies:
```
pip install -r requirements.txt
```

4. One-time database setup:
```
mkdir database
flask db init
flask db stamp 6824450cec8d
flask db upgrade
```

5. Create default admin user:
```
flask create-admin
```

6. Run backend:
```
flask run
```

Backend URL:
```
http://127.0.0.1:5000
```

# Running the Assistant Proxy

This layer handles chat, vision, embeddings, and Pinecone vector search.

Steps:
```
cd assistant-proxy
npm install
npm start
```

Assistant Proxy runs at:
```
http://localhost:4000
```

# MailHog Setup

Start MailHog:
```
mailhog
```

MailHog UI:
```
http://0.0.0.0:8025
```

# Environment Variables

Backend .env:
```
SECRET_KEY=
JWT_SECRET_KEY=
DATABASE_URL=sqlite:///database.db
UPLOAD_FOLDER=static/uploads
MAIL_SERVER=localhost
MAIL_PORT=1025
```

Assistant Proxy .env:
```
GEMINI_API_KEY=
HF_API_KEY=
PINECONE_API_KEY=
PINECONE_INDEX_NAME=pettry-embeddings
PORT=4000
```

Frontend configuration:
```
window.__ASSISTANT_PROXY_URL__ = "http://localhost:4000";
```

# System Overview

Pettry is a full-stack AI-enhanced e-commerce application designed for pet owners.
It includes:
- Customer storefront
- AI assistant (chat and vision)
- Order management
- Pet profiling
- Admin dashboard
- Email notifications (MailHog)
- Embeddings and vector search

# High-Level Architecture

```
┌──────────────────────────┐
│      User Frontend       │
│  Vue + Chat Widget       │
└──────────────▲───────────┘
               │ REST + Proxy Calls
               ▼
┌──────────────────────────┐
│       Flask Backend      │
│ Auth | Pets | Products   │
│ Orders | Chat Context    │
└──────────────▲───────────┘
               │ Server-to-Server
               ▼
┌──────────────────────────┐
│    Assistant Proxy       │
│ Node.js | Gemini | HF    │
│ Pinecone Vector Search   │
└──────────────▲───────────┘
               │ External API Calls
               ▼
┌──────────────────────────┐
│      External APIs       │
│ Gemini | HF | Pinecone   │
└──────────────────────────┘
```

# System Architecture Diagram

```
 User Browser
     |
     v
┌──────────────┐
│ User Frontend│
└──────▲───────┘
       │
       │ REST Calls
       v
┌──────────────┐
│   Backend    │
│ Flask Server │
└──────▲───────┘
       │
       │ Server-to-Server
       v
┌──────────────┐
│Assistant Proxy│
│ Node + Gemini │
└──────▲───────┘
       │
       │ Model + Search
       v
┌──────────────┐
│ External APIs │
│Gemini|HF|Pine │
└──────────────┘
```

# Tech Stack

Frontend:
- Vue 3
- TailwindCSS
- Google OAuth
- WebSpeech API

Backend:
- Flask
- SQLAlchemy ORM
- SQLite
- Flask-JWT-Extended

Assistant Proxy:
- Node.js
- Express
- Gemini API
- HuggingFace Router
- Pinecone

Other:
- MailHog

# Folder Structure

```
project-root/
│
├── backend/
│   ├── app.py
│   ├── models.py
│   ├── apis/
│   └── database/
│
├── user-frontend/
│   ├── index.html
│   ├── app.js
│   └── components/
│
├── admin-frontend/
│   ├── src/
│   └── vite.config.js
│
└── assistant-proxy/
    ├── server.js
    ├── ai-clients.js
    └── package.json
```

# How All Systems Work Together

User ->
Frontend ->
Backend ->
Assistant Proxy ->
Gemini / Pinecone ->
Backend ->
Frontend ->
User

# Troubleshooting

Google OAuth issues:
- Incorrect client ID
- Missing meta tag
- Redirect URL not added in Google console

Proxy not responding:
- Wrong port
- Missing API keys in .env

Mail not arriving:
- MailHog not running
- SMTP port must be 1025

Database errors:
```
flask db upgrade
```

User Panel not loading:
```
npx serve
```

