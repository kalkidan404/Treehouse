# 🌳 Treehouse

### A community built around sharing books.

**Treehouse** is a web-based book-sharing platform designed to help people discover books, connect with other readers, and share physical books within their communities.

Instead of letting books sit unused on shelves, Treehouse gives people a place to lend, borrow, swap, sell, or rent books while discovering readers with similar interests.

The idea is simple: **good books are meant to be shared.**

---

## ✨ Features

### 📚 Book Discovery & Listings

- Browse available books without creating an account.
- Explore books by genre and discover what other readers are sharing.
- View book details, descriptions, images, and availability.
- Create and manage personal book listings.
- Choose from four sharing methods:
  - **Borrow** — lend a book temporarily.
  - **Swap** — exchange books with another reader.
  - **Sell** — make a book available for purchase.
  - **Rent** — offer a book for temporary rental.

### 🤝 Reader Connections

- Connect with other readers.
- Build a network of people who share your reading interests.
- Manage connection requests.
- Access direct messaging after the required connection or request approval.

### 💬 Direct Messaging

- Communicate with connected readers.
- Coordinate book-sharing arrangements.
- Real-time communication powered by Socket.IO.

### 📖 Reading Clubs

Create communities around shared reading interests.

- Discover public reading clubs.
- Request to join approval-based clubs.
- Create private, invitation-only clubs.
- Manage club membership.
- Participate in private member conversations.
- Keep private club discussions accessible only to members.

### 👤 User Profiles

- Create and customize reader profiles.
- Display personal information and reading interests.
- Showcase currently reading books.
- View another reader's profile and listings.

### 🔐 Authentication & Security

- User registration and login.
- JWT-based authentication.
- Secure refresh-token handling.
- Protected application routes.
- Role-aware access control.
- Authorization for private features and resources.

### 🎨 User Experience

- Responsive interface for different screen sizes.
- Light and dark visual themes.
- Clear navigation and organized book discovery.
- Consistent reusable interface components.

---

## 🛠️ Tech Stack

Treehouse uses a full-stack TypeScript-oriented architecture.

| Layer                   | Technology                          |
| ----------------------- | ----------------------------------- |
| Frontend                | React, TypeScript                   |
| Build Tool              | Vite                                |
| Styling                 | Tailwind CSS                        |
| Routing                 | React Router                        |
| Backend                 | Node.js, Express, TypeScript        |
| Database                | PostgreSQL                          |
| ORM                     | Prisma                              |
| Database Hosting        | Supabase                            |
| Authentication          | JWT                                 |
| Real-time Communication | Socket.IO                           |
| Image Storage           | Supabase Storage (where configured) |
| Frontend Deployment     | Vercel                              |
| Backend Deployment      | Render                              |

---

## 🏗️ Architecture

Treehouse separates the frontend, backend, and database responsibilities.

```text
                    TREEHOUSE
                        │
            ┌───────────┴───────────┐
            │                       │
       React Frontend          Express API
       TypeScript              TypeScript
            │                       │
            │                  Prisma ORM
            │                       │
            │                PostgreSQL
            │                  Supabase
            │
       REST API Requests
            │
            └───────────────────────┘

       Real-time Communication
              Socket.IO
```

### Frontend

Responsible for:

- Rendering the user interface.
- Handling navigation and application state.
- Managing forms and user interactions.
- Communicating with the backend API.
- Displaying books, profiles, clubs, and conversations.

### Backend

Responsible for:

- Authentication and authorization.
- Business logic.
- Book listing management.
- User connections.
- Reading club functionality.
- Messaging.
- API validation and error handling.

### Database

PostgreSQL stores the application's persistent data, while Prisma provides database access and schema management.

Supabase provides the hosted PostgreSQL infrastructure.

---

## 📂 Main Application Areas

The application is organized around these major functional areas:

| Module           | Responsibility                                    |
| ---------------- | ------------------------------------------------- |
| Authentication   | Registration, login, sessions, and access control |
| Users & Profiles | Reader information and preferences                |
| Books & Listings | Book information and sharing methods              |
| Discovery        | Browsing and finding available books              |
| Connections      | Reader relationships and connection requests      |
| Messaging        | Communication between connected readers           |
| Reading Clubs    | Public and private reading communities            |
| Notifications    | Relevant user and application updates             |

---

## 🔄 Core User Journey

A typical Treehouse experience looks like this:

1. **Discover** — A visitor browses available books without needing an account.
2. **Join** — The visitor registers to access participation features.
3. **Explore** — The user discovers books, readers, and reading clubs.
4. **Share** — The user lists a book using their preferred sharing method.
5. **Connect** — Readers establish connections and manage requests.
6. **Communicate** — Connected readers coordinate through messaging.
7. **Participate** — Users join reading clubs and engage with their communities.

---

## 🗄️ Database & Data Management

Treehouse uses PostgreSQL with Prisma ORM.

The database supports the application's main entities and their relationships, including:

- Users
- User profiles
- Book listings
- Book genres
- Connections
- Connection requests
- Conversations and messages
- Reading clubs
- Club memberships
- Club invitations
- Notifications

Database schema changes are managed through Prisma migrations.

### Database setup

The application uses environment-based database configuration.

The main database configuration includes:

- `DATABASE_URL` — database connection string.
- `DIRECT_URL` — direct database connection used where required for migrations.

The production database is hosted through Supabase.

---

## ⚙️ Getting Started

### Prerequisites

Before running Treehouse locally, make sure you have:

- Node.js installed.
- npm installed.
- Git installed.
- Access to a PostgreSQL database.
- Required environment variables configured.

### 1. Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd Treehouse
```

### 2. Install dependencies

```bash
npm install
```

If the frontend and backend use separate package configurations, install their dependencies in their respective directories.

### 3. Configure environment variables

Create the required `.env` files using the project's environment templates.

Typical configuration variables include:

```env
DATABASE_URL=
DIRECT_URL=

JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=

APP_BASE_URL=
CORS_ORIGINS=

VITE_API_BASE_URL=
```

Additional variables may be required for storage, email delivery, or other configured services.

**Important:** Never commit real credentials, database passwords, or JWT secrets to GitHub.

### 4. Configure the database

Generate the Prisma client:

```bash
npx prisma generate
```

Apply the existing migrations:

```bash
npx prisma migrate deploy
```

For a local development database where new migrations need to be created, use:

```bash
npx prisma migrate dev
```

### 5. Start the application

Use the development scripts defined in the project configuration.

For example, if the root package provides a development script:

```bash
npm run dev
```

The frontend and backend should both be running and correctly configured to communicate with each other.

---

## 🚀 Deployment

Treehouse uses separate hosting services for its frontend and backend.

| Component           | Hosting  |
| ------------------- | -------- |
| Frontend            | Vercel   |
| Backend API         | Render   |
| PostgreSQL Database | Supabase |

### Deployment considerations

For a successful production deployment:

- Configure the production database connection strings.
- Apply Prisma migrations.
- Set the production frontend URL in the backend configuration.
- Configure CORS to allow the deployed frontend.
- Set secure authentication secrets.
- Configure the frontend API base URL.
- Configure storage credentials where applicable.
- Ensure production cookie and proxy settings are correct.

### Production API

The deployed backend API:

https://treehouse-qevd.onrender.com

---

## 🔒 Security & Privacy

Security is an important part of Treehouse's architecture.

The application uses:

- Authenticated access to protected functionality.
- JWT-based authentication.
- Refresh-token handling.
- Backend authorization checks.
- Protected private club functionality.
- Access restrictions for conversations and membership-related resources.
- Environment variables for sensitive configuration.

Public book discovery does not require authentication, while account-specific functionality is protected.

---

## 🧩 Development Highlights

Some of the important technical challenges addressed during development include:

- Implementing a full-stack TypeScript application.
- Designing relational database models with Prisma.
- Connecting a React frontend to an Express backend.
- Implementing authentication and refresh-token handling.
- Building book-sharing workflows with multiple listing methods.
- Managing user connections and access permissions.
- Implementing public and private reading clubs.
- Integrating real-time communication.
- Configuring production CORS and deployment settings.
- Managing database migrations and production configuration.
- Building reusable frontend components and responsive layouts.

---

## 🔮 Future Improvements

Treehouse can continue evolving with additional community and reading-related functionality.

Potential areas for future development include:

- More advanced book discovery and recommendations.
- Improved reader discovery.
- Enhanced reading club experiences.
- Additional profile customization.
- More detailed reading activity and statistics.
- Further performance and accessibility improvements.

---

## 💡 Why Treehouse?

Physical books have a life beyond the person who first buys them.

A book can be read by multiple people, passed between friends, exchanged with strangers, and become the starting point for a new connection.

Treehouse was created around that idea: making physical book sharing easier while building a community of readers.

**Read. Share. Connect. Grow.**

---

## 👩‍💻 Developer

Built as an independent full-stack web development project.

**GitHub:** [kalkidan404](https://github.com/kalkidan404)

**Project:** Treehouse
