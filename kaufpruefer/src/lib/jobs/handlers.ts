import "server-only";
import { chatCheckJobHandler } from "../chat/service";
import { finderRunJobHandler } from "../finder/service";
import { videoJobHandler } from "../video/jobs";
import { watchCheckJobHandler } from "../watch/service";
import { registerJobHandler } from "./queue";

/** Registriert alle Job-Handler (wird von der Queue bei Bedarf geladen). */
registerJobHandler("video_frames", videoJobHandler);
registerJobHandler("chat_check", chatCheckJobHandler);
registerJobHandler("watch_check", watchCheckJobHandler);
registerJobHandler("finder_run", finderRunJobHandler);
