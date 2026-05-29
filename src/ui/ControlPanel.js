/**
 * ControlPanel: Handles preset buttons, settings, body info, and time controls.
 */
export class ControlPanel {
  /**
   * @param {object} callbacks - { onPreset(name), onTogglePause(), onSlower(), onFaster(), onSettingChange(key, value) }
   */
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.panel = document.getElementById('control-panel');
    this.panelContent = document.getElementById('panel-content');
    this.bodyInfoSection = document.getElementById('body-info');
    this.panelOpenBtn = document.getElementById('panel-open-btn');
    this._collapsed = false;

    this._bindPresets();
    this._bindTimeControls();
    this._bindPanelToggle();
    this._bindSettings();
    this._bindBodyInfo();
  }

  _bindPresets() {
    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const preset = btn.dataset.preset;
        this.callbacks.onPreset?.(preset);
        // Brief visual feedback
        btn.style.boxShadow = '0 0 20px var(--accent-glow)';
        setTimeout(() => { btn.style.boxShadow = ''; }, 300);
      });
    });
  }

  _bindTimeControls() {
    document.getElementById('btn-pause').addEventListener('click', () => {
      const paused = this.callbacks.onTogglePause?.();
      document.getElementById('btn-pause').textContent = paused ? '▶' : '⏸';
    });
    document.getElementById('btn-slower').addEventListener('click', () => {
      this.callbacks.onSlower?.();
    });
    document.getElementById('btn-faster').addEventListener('click', () => {
      this.callbacks.onFaster?.();
    });
  }

  _bindPanelToggle() {
    document.getElementById('panel-toggle').addEventListener('click', () => {
      this._collapsed = true;
      this.panel.classList.add('collapsed');
      this.panelOpenBtn.classList.add('visible');
    });

    this.panelOpenBtn.addEventListener('click', () => {
      this._collapsed = false;
      this.panel.classList.remove('collapsed');
      this.panelOpenBtn.classList.remove('visible');
    });
  }

  _bindSettings() {
    const trailsCb = document.getElementById('setting-trails');
    trailsCb.addEventListener('change', () => {
      this.callbacks.onSettingChange?.('trails', trailsCb.checked);
    });

    const trailLengthSlider = document.getElementById('setting-trail-length');
    trailLengthSlider.addEventListener('input', () => {
      this.callbacks.onSettingChange?.('trailLength', parseInt(trailLengthSlider.value));
    });

    const glowSlider = document.getElementById('setting-glow');
    glowSlider.addEventListener('input', () => {
      this.callbacks.onSettingChange?.('glow', parseInt(glowSlider.value) / 100);
    });
  }

  _bindBodyInfo() {
    document.getElementById('btn-follow')?.addEventListener('click', () => {
      this.callbacks.onSettingChange?.('follow', true);
    });
    document.getElementById('btn-deselect')?.addEventListener('click', () => {
      this.callbacks.onSettingChange?.('deselect', true);
    });
  }

  /**
   * Update the time scale display.
   */
  updateTimeScale(scale) {
    document.getElementById('time-scale-display').textContent =
      scale >= 1 ? `${scale.toFixed(1)}×` : `${scale.toFixed(2)}×`;
  }

  /**
   * Show selected body info.
   */
  showBodyInfo(body) {
    if (!body) {
      this.bodyInfoSection.style.display = 'none';
      return;
    }
    this.bodyInfoSection.style.display = 'block';
    document.getElementById('info-type').textContent = body.type;
    document.getElementById('info-mass').textContent =
      body.mass >= 0.01 ? `${body.mass.toFixed(3)} M☉` : `${(body.mass * 332946).toFixed(1)} M⊕`;
    const vel = Math.sqrt(body.vx ** 2 + body.vy ** 2 + body.vz ** 2);
    document.getElementById('info-velocity').textContent = `${vel.toFixed(2)} AU/yr`;
    document.getElementById('info-position').textContent =
      `(${body.px.toFixed(1)}, ${body.py.toFixed(1)}, ${body.pz.toFixed(1)})`;
  }
}
