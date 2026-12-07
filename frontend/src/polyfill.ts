// stellar-sdk usa Buffer, que el navegador no trae.
import { Buffer } from "buffer";

(globalThis as unknown as { Buffer: typeof Buffer }).Buffer ??= Buffer;
