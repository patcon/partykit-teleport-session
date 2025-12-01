export default class TransferParty {
  constructor(readonly room: Party.Room) {}

  onConnect(connection: Party.Connection, ctx: Party.ConnectionContext) {
    console.log("Client connected to room:", this.room.id);

    connection.addEventListener("message", (evt) => {
      console.log("Message in room", this.room.id, ":", evt.data);

      // Relay to everyone else in the room
      this.room.broadcast(evt.data, [connection.id]);
    });
  }
}

// If using named parties, must export mapping:
export const parties = {
  transfer: TransferParty,
};
