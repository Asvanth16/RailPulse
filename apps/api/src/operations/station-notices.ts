import type { LiveStopDto } from "../dto/live";
import { MessageType, Priority } from "../integrations/deutsche-bahn/types";
import type { StationNotice } from "./operations-alert.types";

export function stationNotices(stationName: string, stops: LiveStopDto[]): StationNotice[] {
  const groups = new Map<string, StationNotice>();
  for (const stop of stops) {
    for (const message of stop.messages ?? []) {
      const text = message.text.trim().replace(/\s+/g, " ");
      if (!text || String(message.priority) === Priority.DONE) continue;
      const kind = message.type === MessageType.DISRUPTION || message.type === MessageType.CAUSE_OF_DELAY
        ? "DISRUPTION" : "ANNOUNCEMENT";
      const key = JSON.stringify([stop.stationEva, kind, text]);
      let notice = groups.get(key);
      if (!notice) {
        notice = { stationName, stationEva: stop.stationEva, kind, text, trains: [], affectedTrains: [] };
        groups.set(key, notice);
      }
      const label = [stop.train.category, stop.train.trainNumber].filter(Boolean).join(" ");
      if (!notice.trains.includes(label)) {
        notice.trains.push(label);
        notice.affectedTrains.push(stop);
      }
    }
  }
  return [...groups.values()];
}
