import axios from "axios";
import { useQuery, QueryClient } from "@tanstack/react-query";
export const cache = new QueryClient({
  defaultOptions: { queries: { retry: false, staleTime: 20000 } },
});
export const preview = import.meta.env.VITE_PREVIEW === "true";
const names = [
  "Indie after dark",
  "Build in 24",
  "Art in motion",
  "Half-court jam",
  "Frame by frame",
  "Word on stage",
];
export const clubs = [
  "Sound Society",
  "Code Collective",
  "Fine Arts Club",
  "Sports Union",
  "Film Society",
].map((name, i) => ({ _id: String(i), name }));
export const sample = names.map((title, i) => ({
  _id: String(i),
  title,
  club: clubs[i % 5],
  category: ["Music", "Tech", "Art", "Sports", "Film", "Culture"][i],
  venue: {
    name: [
      "Open-air theatre",
      "Innovation lab",
      "Studio 02",
      "East court",
      "Main auditorium",
      "Amphitheatre",
    ][i],
  },
  description: [
    "Catch a sunset set by student bands, followed by an open jam. Bring a friend and stay for the acoustic encore.",
    "Build a working prototype with a team of up to four. Mentors will help you shape your first idea into a live demo.",
    "Try printmaking and collaborative mural design. Materials are provided.",
    "Join a three-on-three basketball tournament. Teams meet at the east court.",
    "Watch shorts made by student directors and meet the crews behind the camera.",
    "Share an original poem or come along to hear new voices.",
  ][i],
  startTime: new Date(Date.now() + (2 + i * 2) * 86400000).toISOString(),
  registrationDeadline: new Date(
    Date.now() + (1 + i * 2) * 86400000,
  ).toISOString(),
  capacity: 100,
  seatsTaken: 20 + i * 13,
  fee: 0,
}));
export const api = axios.create({
  baseURL: "/api/v1",
  timeout: 90000,
  withCredentials: true,
});
export async function request(path, method = "get", data, params) {
  if (preview) {
    if (method !== "get") throw Error("Preview only. Accounts are offline.");
    if (path === "auth/me") return null;
    if (path === "clubs") return clubs;
    if (path.startsWith("events/"))
      return sample.find((e) => e._id === path.split("/")[1]);
    if (path === "events")
      return sample.filter(
        (e) =>
          (!params?.category || params.category === e.category) &&
          (!params?.search ||
            e.title.toLowerCase().includes(params.search.toLowerCase())) &&
          (!params?.club || params.club === e.club._id) &&
          (!params?.date || e.startTime.startsWith(params.date)),
      );
    return [];
  }
  try {
    return (
      await api({
        url: path,
        method,
        data,
        params,
        headers:
          data instanceof File
            ? { "Content-Type": data.type }
            : { "Content-Type": "application/json" },
      })
    ).data.data;
  } catch (e) {
    if (path === "auth/me" && e.response?.status === 401) return null;
    throw Error(
      e.response?.data?.error?.message || "Server unavailable. Please retry.",
    );
  }
}
export function useData(path, params, options = {}) {
  return useQuery({
    queryKey: [path, params],
    queryFn: () => request(path, "get", undefined, params),
    enabled: !!path,
    ...options,
  });
}
export const date = (v) =>
  new Date(v).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  }) + " IST";
export const can = (u, p) =>
  u?.role === "super_admin" || u?.permissions?.includes(p);
