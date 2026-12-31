import type { Server as Http } from "node:http";
import { Server } from "socket.io";

let io: Server | undefined;
export function startLive(server: Http) {
  io = new Server(server);
  io.on("connection", (socket) => socket.on("watch", (showId) => {
    if (Number.isInteger(showId)) socket.join(`show:${showId}`);
  }));
}
// sirf us show ko dekhne walon ko batao; data REST se aata hai
export const seatsChanged = (showId: number) => io?.to(`show:${showId}`).emit("seats");
