// Stands in for Google's script in map.spec.ts: just enough of its API for lib/map/google-canvas.ts, drawn as plain
// boxes. It shows that the site's side works, not that Google's does. window.fakeMap moves the map as a visitor would
(() => {
  class FakeMap {
    constructor(element, options) {
      this.element = element;
      this.options = options;
      this.listeners = new Set();
      this.items = new Set();
      this.element.style.background = options.colorScheme === "DARK" ? "#1B2433" : "#EEF1F5";
      window.fakeMap = this;
      window.fakeMapCount = (window.fakeMapCount ?? 0) + 1;
    }
    setOptions(options) {
      Object.assign(this.options, options);
    }
    // Like Google: all of the bounds, and more on the longer side
    fitBounds({ north, south, east, west }) {
      const perPixel = Math.max((north - south) / this.element.clientHeight, (east - west) / this.element.clientWidth);
      this.look((north + south) / 2, (east + west) / 2, perPixel);
    }
    look(lat, lng, perPixel) {
      Object.assign(this, { lat, lng, perPixel });
      this.items.forEach((item) => item.draw());
      setTimeout(() => this.listeners.forEach((listener) => listener()), 50);
    }
    /** What a visitor's drag and zoom do */
    drag(lat, lng) {
      this.look(this.lat + lat, this.lng + lng, this.perPixel);
    }
    zoom(factor) {
      this.look(this.lat, this.lng, this.perPixel / factor);
    }
    getBounds() {
      const height = (this.element.clientHeight * this.perPixel) / 2;
      const width = (this.element.clientWidth * this.perPixel) / 2;
      return { toJSON: () => ({ north: this.lat + height, south: this.lat - height, east: this.lng + width, west: this.lng - width }) };
    }
    addListener(name, listener) {
      if (name === "idle") this.listeners.add(listener);
      return { remove: () => this.listeners.delete(listener) };
    }
    place({ lat, lng }) {
      return { x: (lng - this.lng) / this.perPixel + this.element.clientWidth / 2, y: (this.lat - lat) / this.perPixel + this.element.clientHeight / 2 };
    }
  }

  class FakeMarker extends HTMLElement {
    #map = null;
    #position = null;
    constructor({ map, content, position, title, gmpClickable, zIndex } = {}) {
      super();
      this.append(content);
      this.style.cssText = "position:absolute;transform:translate(-50%,-50%)";
      if (gmpClickable) {
        this.setAttribute("role", "button");
        this.tabIndex = 0;
        this.style.cursor = "pointer";
        const press = () => this.dispatchEvent(new Event("gmp-click"));
        this.addEventListener("click", press);
        this.addEventListener("keydown", (e) => e.key === "Enter" && press());
      }
      this.#position = position ?? null;
      if (title) this.title = title;
      if (zIndex !== undefined) this.zIndex = zIndex;
      this.map = map ?? null;
    }
    set map(map) {
      this.#map?.items.delete(this);
      this.#map = map;
      if (!map) return this.remove();
      map.items.add(this);
      map.element.append(this);
      this.draw();
    }
    set position(position) {
      this.#position = position;
      this.draw();
    }
    set zIndex(value) {
      this.style.zIndex = value;
    }
    draw() {
      if (!this.#map || !this.#position || this.#map.perPixel === undefined) return;
      const { x, y } = this.#map.place(this.#position);
      this.style.left = `${x}px`;
      this.style.top = `${y}px`;
    }
  }
  customElements.define("fake-marker", FakeMarker);

  class FakeCircle {
    constructor({ map, center, radius, strokeColor }) {
      this.center = center;
      this.radius = radius;
      this.element = document.createElement("div");
      this.element.dataset.testid = "area";
      this.element.style.cssText = `position:absolute;border-radius:50%;transform:translate(-50%,-50%);pointer-events:none;border:1.5px solid ${strokeColor};background:${strokeColor}26`;
      this.setMap(map);
    }
    setMap(map) {
      this.map?.items.delete(this);
      this.map = map;
      if (!map) return this.element.remove();
      map.items.add(this);
      map.element.prepend(this.element);
      this.draw();
    }
    draw() {
      const { x, y } = this.map.place(this.center);
      const size = `${(2 * this.radius) / 111_000 / this.map.perPixel}px`;
      Object.assign(this.element.style, { left: `${x}px`, top: `${y}px`, width: size, height: size });
    }
  }

  const libraries = { maps: { Map: FakeMap, Circle: FakeCircle }, marker: { AdvancedMarkerElement: FakeMarker } };
  window.google = { maps: { importLibrary: async (name) => libraries[name] } };
  window[new URL(document.currentScript.src).searchParams.get("callback")]();
})();
