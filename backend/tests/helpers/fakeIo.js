/** Minimal stand-in for the Socket.IO server that records every emit. */
const emitted = [];

export const fakeIo = {
  emitted,
  to(room) {
    return {
      emit(event, payload) {
        emitted.push({ room, event, payload });
      },
    };
  },
  emit(event, payload) {
    emitted.push({ room: null, event, payload });
  },
  reset() {
    emitted.length = 0;
  },
};
