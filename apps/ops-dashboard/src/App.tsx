import { useEffect, useState } from "react";

import "./App.css";

import Login from "./pages/Login";
import OperationsDashboard from "./pages/OperationsDashboard";
import LiveTrainsPage from "./pages/LiveTrainsPage";
import TrainDetailsPage from "./pages/TrainDetailsPage";

import type { LiveTrain } from "./types/operations.types";

type AppPage = "dashboard" | "live-trains" | "train-details";

function App() {
  const [authenticated, setAuthenticated] = useState(
    Boolean(localStorage.getItem("railpulse_access_token")),
  );

  const [currentPage, setCurrentPage] = useState<AppPage>("dashboard");

  const [fromAlerts, setFromAlerts] = useState(false);
  const [selectedTrain, setSelectedTrain] = useState<LiveTrain | null>(null);

  useEffect(() => {
    function handleAuthExpired() {
      setAuthenticated(false);

      setCurrentPage("dashboard");

      setSelectedTrain(null);
    }

    window.addEventListener("railpulse:auth-expired", handleAuthExpired);

    return () => {
      window.removeEventListener("railpulse:auth-expired", handleAuthExpired);
    };
  }, []);

  // =========================
  // Authentication
  // =========================

  if (!authenticated) {
    return (
      <Login
        onLoginSuccess={() => {
          setAuthenticated(true);

          setCurrentPage("dashboard");

          setSelectedTrain(null);
        }}
      />
    );
  }

  // =========================
  // Train Details
  // =========================

  if (currentPage === "train-details" && selectedTrain) {
    return (
      <TrainDetailsPage
        key={`${selectedTrain.stationEva}-${selectedTrain.train.trainNumber}`}
        trainNumber={String(selectedTrain.train.trainNumber)}
        stationEva={selectedTrain.stationEva}
        initialTrain={selectedTrain}
        backLabel={fromAlerts ? "Back to Dashboard" : "Back to Live Trains"}
        onBack={() => {
          setCurrentPage(fromAlerts ? "dashboard" : "live-trains");

          setSelectedTrain(null);
        }}
      />
    );
  }

  // =========================
  // Live Trains
  // =========================

  if (currentPage === "live-trains") {
    return (
      <LiveTrainsPage
        onBack={() => {
          setCurrentPage("dashboard");
        }}
        onNavigateToTrainDetails={(train) => {
          /*
           * Keep the complete LiveTrain snapshot.
           *
           * stationEva is part of the LiveTrain contract
           * and is required by Train Details.
           */
          setFromAlerts(false);
          setSelectedTrain({
            ...train,
            stationEva: train.stationEva,
          });

          setCurrentPage("train-details");
        }}
      />
    );
  }

  // =========================
  // Dashboard
  // =========================

  return (
    <OperationsDashboard
      onOpenAlert={(train) => {
        setFromAlerts(true);
        setSelectedTrain(train);
        setCurrentPage("train-details");
      }}
      onNavigateToLiveTrains={() => setCurrentPage("live-trains")}
    />
  );
}

export default App;
