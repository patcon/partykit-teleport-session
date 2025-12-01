export default class TransferParty {
  constructor(readonly room) {}
  onConnect(conn) {
    console.log("[Server] client connected to room:", this.room.id);
  }
  onMessage(msg, sender) {
    console.log("[Server] got message:", msg);
    this.room.broadcast(msg, [sender.id]);
  }
}
