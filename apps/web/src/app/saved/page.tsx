import { permanentRedirect } from "next/navigation";
import { TRACKER_PATH } from "@/lib/cards/constants";

/** The tracker's old address (it was called Saved until 2026-11-30): links and bookmarks go on to `/tracker`. */
export default function OldSavedPage() {
  permanentRedirect(TRACKER_PATH);
}
