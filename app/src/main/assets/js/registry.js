window.ArcadeRegistry = (function () {
  const games = [];
  return {
    register(gameDef) {
      games.push(gameDef);
    },
    getAll() {
      return games;
    },
    getById(id) {
      return games.find(g => g.id === id);
    }
  };
})();
