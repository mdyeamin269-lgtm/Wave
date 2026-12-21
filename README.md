# WaveLab — Interactive Wave Studio

An interactive, browser-based physics visualizer for exploring waves, wave equations, and harmonic motion in real time.

**[Live Demo →](https://mdyeamin269-lgtm.github.io/Wave/)**

---

## Features

- **Interactive Wave Lab**
  - Switch between **`y(x)`**, **`y(x) + y(t)`**, and **`2D Field`** views.
  - Toggle visual overlays: **Medium Particles**, **Labels ($A, \lambda$)**, **Envelope**, **Grid**, and **Trace Ghost**.
  - Hover directly over the canvas to inspect coordinates and wave values.
  - Playback controls with play/pause, step forward/back, time scrubber, **Speed** multiplier, and **Window** zoom.
- **Wave Variables & Physics Lock**
  - Real-time sliders for **Amplitude ($A$)**, **Frequency ($f$)**, **Wavelength ($\lambda$)**, **Phase Shift ($\phi$)**, and **Vertical Offset ($y_0$)**.
  - **Physics Link ($v = f \cdot \lambda$):** choose **Free**, **Lock $v$**, or **Lock $\lambda$** to see how changing one parameter affects the others.
- **Live Readouts**
  - Automatically calculates **Wavelength ($\lambda$)**, **Frequency ($f$)**, **Period ($T$)**, **Wave Speed ($v$)**, **Peak-to-Peak**, **RMS Value**, and **Angular Frequency / Wavenumber ($\omega / k$)**.
- **Additional Tools**
  - **Equation Studio** for exploring wave formulas.
  - **Wave Library** with 20 wave presets.
  - **Properties Guide** and **About This Wave** explanations.
  - Built-in **Sound** toggle and reset button.

## Governing Equation

For a traveling sine wave, WaveLab plots:

$$y(x, t) = A \sin(kx - \omega t + \phi) + y_0$$

where $k = \frac{2\pi}{\lambda}$, $\omega = 2\pi f$, and $v = f \cdot \lambda$.

## Running Locally

If you want to run the site on your own machine:

1. Clone the repository:
   ```bash
   git clone [https://github.com/mdyeamin269-lgtm/Wave.git](https://github.com/mdyeamin269-lgtm/Wave.git)
   cd Wave
   
## Acknowledgments
Built with AI assistance as an interactive wave visualization project.
