module.exports = { test: { include: ['tests/**/*.test.js'], environment: 'node', pool: 'forks', poolOptions: { forks: { maxForks: 2 } } } };
