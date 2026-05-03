/**
 * Static explainer — sourced from project docx; journal copy adapted to match in-app export (no built-in notes UI).
 */
export function WhatPaintingReveals() {
  return (
    <div className="reveal-page">
      <div className="reveal-inner">
        <article className="reveal-article">
          <h1 className="reveal-title">What does painting reveal?</h1>

          <p className="reveal-lede">
            EmoPaint uses your device&apos;s camera and MediaPipe facial recognition to detect your real facial expressions
            in real time. These expressions are then translated into abstract generative art — so every painting is
            uniquely shaped by your face, your mood, your moment.
          </p>

          <h2 className="reveal-h2">Is it true to my actual emotions?</h2>

          <p>
            <strong>Yes, partly.</strong> Here&apos;s how it works:
          </p>

          <ul className="reveal-list">
            <li>
              Your facial expressions are captured and mapped to visual parameters like colour, palette, hue shift, style,
              and duration.
            </li>
            <li>The result is a genuine reflection of what your face was doing — it&apos;s not random or made up.</li>
            <li>
              But it&apos;s not a clinical measurement. The output is abstract art, not a mood report. Think of it as a
              creative translation of your expressions — emotionally inspired, not emotionally exact.
            </li>
          </ul>

          <p className="reveal-strong-intro">
            <strong>Keep in mind:</strong>
          </p>
          <ul className="reveal-list">
            <li>
              Facial expressions don&apos;t always match inner feelings (you might smile while feeling anxious, or look
              neutral while deeply content).
            </li>
            <li>The generative algorithm adds its own artistic layer on top of the raw data.</li>
          </ul>

          <h2 className="reveal-h2">So is it fiction?</h2>

          <p>
            Not at all — but it&apos;s not a perfect mirror either. It lives in the space in between:
          </p>
          <ul className="reveal-list">
            <li>
              <strong>Grounded in real data</strong> — your actual facial expressions drive the art.
            </li>
            <li>
              <strong>Elevated by creativity</strong> — the algorithm interprets and transforms that data into something
              visual and abstract.
            </li>
          </ul>

          <p className="reveal-pullquote">
            The best way to think of it: each painting is a creative fingerprint of your mood 🎨
          </p>

          <h2 className="reveal-h2">Want more emotional honesty?</h2>

          <p>
            <strong>Save your image.</strong> After each session, download or share your painting and add your own notes
            in a journal about how you actually felt. Over time you can build a personal emotional diary — pairing what
            your face suggested with what you actually felt.
          </p>

          <h2 className="reveal-h2">In summary</h2>

          <div className="reveal-table-wrap">
            <table className="reveal-table">
              <thead>
                <tr>
                  <th scope="col">Aspect</th>
                  <th scope="col">How it works</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Input</td>
                  <td>Real-time facial expressions via camera</td>
                </tr>
                <tr>
                  <td>Processing</td>
                  <td>MediaPipe detection → generative art algorithm</td>
                </tr>
                <tr>
                  <td>Output</td>
                  <td>Abstract painting unique to your moment</td>
                </tr>
                <tr>
                  <td>Accuracy</td>
                  <td>Emotionally inspired, not clinically precise</td>
                </tr>
                <tr>
                  <td>Privacy</td>
                  <td>Everything stays on your device by default</td>
                </tr>
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </div>
  );
}
