export interface ConnectionReadyPayload {
  socketId: string;
  connectedAt: string;
}

export interface SubscribeOperationsPayload {}

export interface SubscriptionSuccessPayload {
  subscription: "operations" | "train" | "user";

  trainNumber?: string;

  userId?: string;

  room: string;
}

export interface SubscriptionErrorPayload {
  message: string;
}

export interface TrainUpdatedEvent {
  trainNumber: string;

  category: string;

  stationEva: number;

  origin?: string;
  destination?: string;
  previousStations?: string[];
  nextStations?: string[];

  plannedArrival: string | null;

  actualArrival: string | null;

  plannedDeparture: string | null;

  actualDeparture: string | null;

  arrivalDelayMinutes: number;

  departureDelayMinutes: number;

  plannedPlatform: string | null;

  actualPlatform: string | null;

  cancelled: boolean;

  updatedAt: string;
}

export interface TrainDelayUpdatedEvent {
  trainNumber: string;

  stationEva: number;

  arrivalDelayMinutes: number;

  departureDelayMinutes: number;

  updatedAt: string;
}

export interface TrainPlatformChangedEvent {
  trainNumber: string;

  stationEva: number;

  plannedPlatform: string | null;

  actualPlatform: string | null;

  updatedAt: string;
}

export interface TrainCancelledEvent {
  trainNumber: string;

  stationEva: number;

  cancelled: boolean;

  updatedAt: string;
}

export type OperationsWebSocketEvent =
  | {
      type: "train:updated";
      data: TrainUpdatedEvent;
    }
  | {
      type: "train:delay_updated";
      data: TrainDelayUpdatedEvent;
    }
  | {
      type: "train:platform_changed";
      data: TrainPlatformChangedEvent;
    }
  | {
      type: "train:cancelled";
      data: TrainCancelledEvent;
    };

export type WebSocketEvent =
  | "connection:ready"
  | "subscription:success"
  | "subscription:error"
  | "train:updated"
  | "train:delay_updated"
  | "train:platform_changed"
  | "train:cancelled"
  | "operations:refreshed"
  | "alert:triggered";

export interface SubscribeTrainPayload {
  trainNumber: string;
}

export interface AlertTriggeredPayload {
  alertId: string;

  alertType:
    | "DELAY"
    | "PLATFORM_CHANGE"
    | "CANCELLATION"
    | "DEPARTURE_REMINDER"
    | "ARRIVAL_REMINDER";

  trainNumber: string;

  stationEva: number | null;

  title: string;

  message: string;

  triggeredAt: string;
}

export interface SubscribeUserPayload {
  userId: string;
}

export interface UserSubscriptionSuccessPayload {
  subscription: "user";
  userId: string;
  room: string;
}

export interface WebSocketEventPayload<T = unknown> {
  event: WebSocketEvent;
  data: T;
}

export type OperationsSubscriptionSuccessPayload = SubscriptionSuccessPayload & {
  subscription: "operations";
};

export type TrainUpdatedPayload = TrainUpdatedEvent;
export type TrainDelayUpdatedPayload = TrainDelayUpdatedEvent;
export type TrainPlatformChangedPayload = TrainPlatformChangedEvent;
export type TrainCancelledPayload = TrainCancelledEvent;
