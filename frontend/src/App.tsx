import { Route, Routes } from "react-router-dom";
import { LegacyGamePage } from "./pages/LegacyGamePage";

export function App() {
  return <Routes><Route path="*" element={<LegacyGamePage />} /></Routes>;
}
