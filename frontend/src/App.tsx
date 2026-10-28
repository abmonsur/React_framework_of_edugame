import { Navigate, Route, Routes } from "react-router-dom";
import { NativeScreens } from "./components/NativeScreens";

export function App() {
  // Native feature trees remain mounted across screen and tab changes.
  return <><NativeScreens /><Routes>
    <Route path="/" element={null} /><Route path="/games" element={null} />
    <Route path="/games/:gameId" element={null} />
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></>;
}
