# SplitMate – Smart Expense Splitting Application

SplitMate is a smart group expense management application designed to make splitting expenses between friends, roommates, and travel groups simple and transparent.

It helps groups record shared expenses, calculate individual contributions, track balances, and settle debts without the confusion of manual calculations.

With AI-powered expense entry and an automatic settlement algorithm, SplitMate makes managing shared finances easier.

## ✨ Features

### 🔐 User Authentication
- User registration and login using email and password.
- Secure authentication and session management.
- Forgot password and password reset functionality.

### 👥 Group & Trip Management
- Create and manage trips or groups.
- Invite friends using shareable invitation links.
- Allow invited members to join existing groups.
- View group members and their participation.

### 💰 Expense Management
- Allow members to add their own expenses.
- Record who paid and who participated in an expense.
- Support equal splitting and custom amount splitting.
- Edit and delete existing expenses.
- Maintain a detailed expense history.

### 🤖 AI-Powered Expense Entry
- Enter expenses using natural language.
- Use Gemini AI to understand expense descriptions.
- Automatically identify expense details such as payer, amount, and participants.
- Review extracted information before saving.

### 📊 Balance & Settlement Management
- Automatically calculate how much each member owes.
- Track individual balances within a group.
- Generate optimized settlement suggestions.
- Minimize unnecessary transactions using a settlement algorithm.
- Allow the sender to mark a payment as paid.
- Require the recipient to confirm the payment.

### 📜 Activity History
- Track group expense activities.
- Maintain a history of expense additions, updates, and deletions.
- Track payment and settlement confirmations.

## 🛠️ Tech Stack

**Frontend**
- React.js
- Vite
- Tailwind CSS
- JavaScript

**Backend**
- Node.js
- Express.js
- JavaScript

**Database**
- MongoDB
- Mongoose

**AI Integration**
- Google Gemini API

**Core Logic**
- Custom JavaScript expense-splitting algorithm
- Balance calculation
- Optimized debt settlement algorithm

## 🏗️ Application Architecture

SplitMate follows a client-server architecture.

1. **Frontend:** React handles the user interface and user interactions.
2. **Backend:** Express.js provides REST APIs and handles application logic.
3. **Database:** MongoDB stores users, trips, expenses, and settlements.
4. **AI Integration:** Gemini API extracts structured expense information from natural-language input.
5. **Settlement Engine:** JavaScript algorithms calculate balances and optimize settlements.

**Main Database Collections:**
- `users` – Stores user account information.
- `trips` – Stores group and trip information.
- `expenses` – Stores expense records and split details.
- `settlements` – Stores payment and confirmation records.

## 🚀 Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- MongoDB
- Google Gemini API key

### 1. Clone the Repository

```bash
git clone <your-repository-url>
cd SplitMate
```

### 2. Install Dependencies

Install frontend dependencies:

```bash
cd client
npm install
```

Install backend dependencies:

```bash
cd ../server
npm install
```

### 3. Configure Environment Variables

Create a `.env` file inside the backend directory.

```env
PORT=5000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret
GEMINI_API_KEY=your_gemini_api_key
```

Create a frontend `.env` file if required:

```env
VITE_API_URL=http://localhost:5000
```

Use the environment variable names expected by your application if they differ from these examples.

### 4. Start the Backend

```bash
cd server
npm run dev
```

### 5. Start the Frontend

Open another terminal:

```bash
cd client
npm run dev
```

### 6. Open the Application

Visit the local Vite URL displayed in your terminal, usually:

```text
http://localhost:5173
```

## 🔒 Security Considerations

- Passwords should be securely hashed.
- Authentication tokens and sessions should be protected.
- Environment variables must not be committed to GitHub.
- Backend APIs should validate user permissions.
- Only authorized group members should access group expenses.
- Payment confirmations should be validated on the backend.

## 🎯 Project Goal

The goal of SplitMate is to simplify shared expense management by combining AI-powered expense entry, automatic balance calculations, and optimized settlements in one easy-to-use application.

Instead of manually calculating who owes whom, SplitMate handles the calculations and helps groups settle expenses transparently.

## 👩‍💻 Author

**Mitta Sujana**

GitHub: [sujana15](https://github.com/sujana15)

---

*SplitMate – Split expenses, not friendships!*
