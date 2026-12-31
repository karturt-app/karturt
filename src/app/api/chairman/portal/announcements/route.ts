import { getDb } from "@/db/client";
import { getCurrentPrincipal } from "@/lib/auth/principal";
import { createPortalAnnouncement } from "@/lib/portal/service";
import { notifyAllRtPush } from "@/lib/push/service";
import {
  checkSameOriginPortalMutation,
  parsePortalJsonBody,
  portalErrorResponse,
  portalJson,
} from "../helpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const originError = checkSameOriginPortalMutation(request);
    if (originError) return originError;

    const principal = await getCurrentPrincipal();
    const parsedBody = await parsePortalJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    let sendPush = true;
    let announcementInput: unknown = parsedBody.data;
    if (
      parsedBody.data &&
      typeof parsedBody.data === "object" &&
      !Array.isArray(parsedBody.data)
    ) {
      const record = { ...(parsedBody.data as Record<string, unknown>) };
      if ("sendPush" in record) {
        sendPush = record.sendPush !== false;
        delete record.sendPush;
      }
      announcementInput = record;
    }

    const db = getDb();
    const announcement = await createPortalAnnouncement(db, principal, announcementInput);

    let pushSent = 0;
    if (sendPush && principal.rtUnitId) {
      const dispatch = await notifyAllRtPush(db, principal.rtUnitId, {
        title: announcement.isPinned
          ? "Pengumuman Penting RT.05"
          : "Pengumuman Baru RT.05",
        body: announcement.title,
        url: "/app/info",
        tag: `announcement-${announcement.id}`,
      });
      pushSent = dispatch.sent;
    }

    return portalJson(
      {
        announcement,
        pushSent,
        message:
          pushSent > 0
            ? `Pengumuman diterbitkan dan notifikasi dikirim ke ${pushSent} perangkat warga.`
            : "Pengumuman berhasil diterbitkan.",
      },
      201,
    );
  } catch (error) {
    return portalErrorResponse(error, "Pengumuman belum dapat disimpan. Silakan coba lagi.");
  }
}
