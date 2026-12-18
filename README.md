# NexusDrive Frontend: delivery ETA and delay-risk dashboard

**NexusDrive** is an open-source machine learning prototype by Muhammad Hamza Khan that predicts the delivery time (ETA) of a last-mile order and flags whether it is likely to be delayed. This repository is its web dashboard: a React, TypeScript and Vite single-page app that collects a route and conditions, calls the NexusDrive FastAPI service, and shows the predicted ETA and a delay-risk flag.

[Case study](https://muhammadhamzakhan.vercel.app/projects/nexusdrive/) · [Backend and models](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive) · [Airflow ETL pipeline](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive-ETL-pipeline-Airflow)

![React](https://img.shields.io/badge/React-19.1.1-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7.1.7-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.1.16-38B2AC?logo=tailwind-css&logoColor=white)

## At a glance

| | |
|---|---|
| What it does | Predicts delivery ETA and a yes/no delay flag for a route |
| Models | Two LightGBM models in scikit-learn pipelines (ETA regressor, delay classifier), in the [NexusDrive backend](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive) |
| API | FastAPI `POST /predict`, with Redis caching |
| Training data | LaDe last-mile delivery data (five Chinese cities) and the Amazon Delivery Dataset, with Open-Meteo weather |
| Recorded results (8 Sep 2025) | ETA MAE 0.94, RMSE 1.31, R² 0.45; delay accuracy 79.7%, ROC AUC 0.91 (units, split and baseline not recorded) |
| Status | Prototype. Lahore routes are illustrative; only short urban routes (about 25 km or less) are meaningful |

## What the dashboard shows

One scrolling page:

- **Prediction**: pick a start and destination, press Predict ETA, and see the model's ETA with an "On track" or "Delay likely" flag.
- **Conditions and route**: traffic level, area type, live weather for the destination from the Open-Meteo API, and an OpenStreetMap route map.
- **Model**: the recorded evaluation metrics and the limits of the training data.
- **History**: predictions run in this browser session, newest first.
- **How a prediction is made**: a dialog explaining the inputs, models, caching and scope.

The dashboard checks `GET /health` and says when the prediction API is offline.

## Screenshots

These show an earlier version of the interface. Current screenshots and a demo video are in the [backend README](https://github.com/Muhammad-Hamza-Khan-03/NexusDrive#demo).

![Earlier NexusDrive prediction dashboard](./images/Screenshot%202025-11-12%20at%2011-47-01%20nexusdrive-frontend.png)

---

## Tech Stack

### Frontend Framework
- **React 19.1.1**: Modern React with latest features
- **TypeScript 5.9.3**: Type-safe development
- **Vite 7.1.7**: Lightning-fast build tool and dev server

### Styling & UI
- **Tailwind CSS 4.1.16**: Utility-first CSS framework
- **Lucide React**: Modern icon library
- **Custom Gradients**: Beautiful gradient-based design system

### External APIs
- **Open-Meteo API**: Real-time weather data
- **OpenStreetMap**: Embedded route map
- **Backend ML API**: Custom prediction endpoint

### Development Tools
- **ESLint**: Code linting and quality checks
- **TypeScript ESLint**: TypeScript-specific linting rules
- **Vite Plugins**: React and Tailwind CSS integration

---

## 📦 Installation

### Prerequisites
- **Node.js** (v18 or higher recommended)
- **npm** or **yarn** package manager
- **Backend API** running on `http://127.0.0.1:8000` (for full functionality)

### Setup Steps

1. **Clone the repository**
   ```bash
   git clone https://github.com/your-username/NexusDrive-frontend.git
   cd NexusDrive-frontend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start the development server**
   ```bash
   npm run dev
   ```

4. **Open your browser**
   Navigate to `http://localhost:3000` (or the port shown in terminal)

---

## 🎯 Usage

### Running Predictions

1. **Select Locations**
   - Click on "Start Location" or "Destination" buttons
   - Choose from preset cities (Lahore, Islamabad, Karachi, etc.)
   - Or select custom location with coordinates

2. **Configure Parameters**
   - Weather data is automatically fetched for the destination
   - Select traffic condition (Light, Normal, Heavy, Congested)
   - Choose AOI type (Residential, Commercial, Industrial)

3. **Generate Prediction**
   - Click "Generate Prediction" button
   - View results including:
     - Predicted ETA (in minutes)
     - Delay risk assessment
     - Model confidence score
     - Impact factor analysis

### API Configuration

The application expects a backend API at `http://127.0.0.1:8000` with:
- `GET /health`: Health check endpoint
- `POST /predict`: ML prediction endpoint

Update the API URL in `src/components/Dashboard.tsx` if your backend runs on a different address.

---

## 📁 Project Structure

```
nexusdrive-frontend/
├── public/                 # Static assets
├── images/                 # Screenshots and images
│   ├── Screenshot 2025-11-12 at 11-47-01 nexusdrive-frontend.png
│   ├── Screenshot 2025-11-12 at 11-47-59 nexusdrive-frontend.png
│   └── Screenshot 2025-11-12 at 11-48-12 nexusdrive-frontend.png
├── src/
│   ├── components/         # React components
│   │   └── Dashboard.tsx   # Main dashboard component
│   ├── assets/             # Images and static files
│   ├── App.tsx             # Root component
│   ├── main.tsx            # Application entry point
│   └── index.css           # Global styles
├── index.html              # HTML template
├── package.json            # Dependencies and scripts
├── tsconfig.json           # TypeScript configuration
├── vite.config.ts          # Vite configuration
├── tailwind.config.ts      # Tailwind CSS configuration
└── README.md               # This file
```

---

## 🚦 Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server with hot reload |
| `npm run build` | Build production-ready bundle |
| `npm run preview` | Preview production build locally |
| `npm run lint` | Run ESLint to check code quality |

---

## 🔌 API Integration

### Backend Requirements

The frontend communicates with a backend ML service that should provide:

**Health Check Endpoint**
```http
GET /health
```

**Prediction Endpoint**
```http
POST /predict
Content-Type: application/json

{
  "order_id": number,
  "distance_km": number,
  "relative_humidity_2m (%)": number,
  "cloud_cover (%)": number,
  "wind_speed_10m (km/h)": number,
  "precipitation (mm)": number,
  "accept_hour_sin": number,
  "accept_hour_cos": number,
  "accept_dow_sin": number,
  "accept_dow_cos": number,
  "Weather_Label": string,
  "Traffic_Label": string,
  "city": string,
  "aoi_type": number
}
```

**Response Format**
```json
{
  "order_id": number,
  "city": string,
  "Predicted_ETA": number,
  "Predicted_Delay": number
}
```

---

## 🎨 Key Features Explained

### Weather Data Integration
- Automatically fetches real-time weather data from Open-Meteo API
- Determines weather labels (Clear, Cloudy, Rainy, Foggy, Stormy, etc.)
- Updates when destination location changes

### Location Selection
- Preset Lahore areas: Gulberg, Johar Town, Model Town, DHA Phase 5, Garden Town, Walled City

### ML Model Integration
- Sends comprehensive feature set to backend ML model
- Includes temporal features (hour, day of week) with sine/cosine encoding
- Calculates distance using Haversine formula
- Displays the predicted ETA and a delay flag (the model produces no confidence score)


---

## 🧪 Development

### Code Quality
- **TypeScript**: Full type safety throughout the codebase
- **ESLint**: Enforced code quality standards
- **Component Architecture**: Modular, reusable components

### Best Practices
- Functional components with React hooks
- Proper error handling and loading states
- Responsive design principles
- Accessibility considerations

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request. For major changes, please open an issue first to discuss what you would like to change.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

---

## 📄 License

This project is open source and available under the [MIT License](LICENSE).

---

## 👤 Author

**Hamza Khan**

- Email: [hamzakhan102003@gmail.com](mailto:hamzakhan102003@gmail.com)
- GitHub: [@Muhammad-Hamza-Khan-03](https://github.com/Muhammad-Hamza-Khan-03)

---

## Acknowledgments

- **Open-Meteo** for providing free weather API
- **OpenStreetMap** for map visualization
- **Vite** team for the amazing build tool

---

<div align="center">

**Built using React, TypeScript, and Vite**

⭐ Star this repo if you find it helpful!

</div>
