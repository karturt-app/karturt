export type LiveCameraStatus = "online" | "warning" | "offline";

export interface LiveCctvCamera {
  id: string;
  name: string;
  location: string;
  status: LiveCameraStatus;
  resolution: string;
  subResolution: string;
  uptime: number;
  lastEvent: string;
  lastEventMinutesAgo: number;
  streamUrl: string | null;
  subStreamUrl: string | null;
  snapshotUrl: string | null;
  streamType: "hls" | "rtsp" | null;
  area: string;
  hasAudio: boolean;
  isSample?: boolean;
}

export interface LiveCctvFeedResponse {
  cameras: LiveCctvCamera[];
  sourceUrl: string;
  fetchedAt: string;
  upstreamOk: boolean;
  message?: string;
}
