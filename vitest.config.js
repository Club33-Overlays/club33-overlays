module.exports = { test: { include: ['tests/**/*.test.js'], environment: 'node', pool: 'forks', poolOptions: { forks: { minForks: 1, maxForks: 2 } } } };
