// Tests only. Spec 0130 step 8c: jsdom 31 has no AnimationEvent, but its
// element style now knows `WebkitAnimation`. React picks the event it listens
// for from those two: with no AnimationEvent and a WebkitAnimation style it
// listens for "webkitAnimationEnd", and an `onAnimationEnd` never hears the
// "animationend" every browser sends (and the tests fire). Every browser we
// support has AnimationEvent, so the test page gets one too -- before
// react-dom loads (test-setup.ts imports this first).

if (typeof window !== "undefined" && !("AnimationEvent" in window)) {
  class AnimationEvent extends Event {
    readonly animationName: string;
    readonly elapsedTime: number;
    readonly pseudoElement: string;
    constructor(type: string, init: AnimationEventInit = {}) {
      super(type, init);
      this.animationName = init.animationName ?? "";
      this.elapsedTime = init.elapsedTime ?? 0;
      this.pseudoElement = init.pseudoElement ?? "";
    }
  }
  for (const target of [window, globalThis])
    Object.defineProperty(target, "AnimationEvent", {
      value: AnimationEvent,
      configurable: true,
      writable: true,
    });
}

export {};

// Spec 0267 -- jsdom lays nothing out and has no scrollIntoView: a page that
// brings a box into sight scrolls nothing here. Newer Chrome returns a promise
// from it, so the stub does too (an effect that returned it broke Admin).
if (typeof Element !== "undefined")
  Object.assign(Element.prototype, { scrollIntoView: () => Promise.resolve() });
