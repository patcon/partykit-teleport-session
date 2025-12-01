## 🎈 partykit-teleport-session

A proof-of-concept for easily transferring sessions between devices using PartyKit.

The goal is to use this to allow xid's to be transferred to other devices without login.

## Technologies Used
- PartyKit. Easily manage websocket commnication between devices.
    - ESBuild. Build process under PartyKit deployment.
    - Cloudflare Web Workers. Free hosting of PartyKit servers. (can self host on any edge network)

## Features

- [x] simple session ID transfer, auto-send on arrival of 2nd device
- [ ] option to send vs receive after pairing
- [ ] show devices in transfer room
    - [ ] warn if too many devices present
- [ ] UX to confirm session override
- [ ] UX to store previous session IDs (so can revert)
