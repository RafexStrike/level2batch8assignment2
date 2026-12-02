import { startServer } from "./server.js";

startServer().catch((error: unknown) => {
	const message = error instanceof Error ? error.message : "Application startup failed.";
	console.error(message);
	process.exitCode = 1;
});