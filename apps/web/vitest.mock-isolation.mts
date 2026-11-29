// How every Vitest project keeps one test's mocks out of the next, so no
// test's result depends on the tests that ran before it (#1206).
//
// Before each test, every mock goes back to the implementation it was made
// with: vi.fn(impl) to impl, a bare vi.fn() to returning undefined, so an
// answer one test gave with mockResolvedValue or mockImplementation is gone
// in the next. Vitest clears the recorded calls by default, but keeps those
// answers. Every vi.spyOn spy is also taken off the object it spied on.
//
// So a test, or its beforeEach, sets up every answer it relies on. One set
// up at a file's top or in beforeAll is gone by the first test.
interface MockIsolation {
  mockReset: boolean;
  restoreMocks: boolean;
}

const MOCK_ISOLATION: MockIsolation = {
  mockReset: true,
  restoreMocks: true,
};

export { MOCK_ISOLATION };
