import { printBanner, _resetBannerForTests } from '../src/banner';

describe('printBanner', () => {
  const g = globalThis as any;
  let spy: jest.SpyInstance;

  beforeEach(() => {
    _resetBannerForTests();
    g.window = {};
    spy = jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    spy.mockRestore();
    delete g.window;
  });

  it('prints once even if called twice', () => {
    printBanner();
    printBanner();
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('uses the brand colors', () => {
    printBanner();
    const args = spy.mock.calls[0];
    expect(args).toContain('color:#7C3AED;font-family:monospace;font-weight:bold;');
    expect(args).toContain('color:#9D5FF0;font-family:monospace;');
  });

  it('prints nothing without window (SSR / Node)', () => {
    delete g.window;
    printBanner();
    expect(spy).not.toHaveBeenCalled();
  });
});
