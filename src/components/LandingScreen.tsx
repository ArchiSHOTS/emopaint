import { useId, useState } from 'react';

type Props = {
  onContinue: () => void;
};

export function LandingScreen({ onContinue }: Props) {
  const agreeId = useId();
  const [agreed, setAgreed] = useState(false);

  return (
    <div className="landing">
      <div className="landing-inner">
        <header className="landing-header">
          <h1 className="landing-logo">EmoPaint</h1>
          <p className="landing-tagline">Generative artwork from your camera — processed entirely on your device.</p>
        </header>

        <section className="landing-section" aria-labelledby="landing-privacy-heading">
          <h2 id="landing-privacy-heading" className="landing-h2">
            Privacy
          </h2>
          <ul className="landing-list">
            <li>
              <strong>No cloud storage.</strong> Your session is not uploaded or saved on our servers; inference and
              painting run in your browser.
            </li>
            <li>
              <strong>No accounts.</strong> There is no sign-up or login, and we do not collect personal profiles or
              identifiers through this app.
            </li>
            <li>
              <strong>No IP logging.</strong> We do not retain visitor IP addresses for EmoPaint.
            </li>
            <li>
              <strong>Keep your own copy.</strong> If you want a record for journaling or personal archives, download or
              save your image yourself — we do not keep a copy for you.
            </li>
          </ul>
        </section>

        <section className="landing-section landing-disclaimer" aria-labelledby="landing-science-heading">
          <h2 id="landing-science-heading" className="landing-h2">
            Scientific basis &amp; careful use
          </h2>
          <p className="landing-prose">
            EmoPaint uses established <strong>computer-vision</strong> techniques (facial landmarks and blendshape-style
            signals) as <strong>inputs to art</strong>, not as a medical device. That pipeline rests on peer-reviewed
            engineering and research literature, but it is <strong>not</strong> calibrated or validated for clinical or
            psychological assessment.
          </p>
          <p className="landing-prose landing-prose--warn">
            Treat outputs as <strong>exploratory and creative</strong>.{' '}
            <strong>We do not recommend EmoPaint for mental health diagnosis, screening, or treatment decisions.</strong>{' '}
            If you are struggling or need clinical support, please contact a qualified professional or crisis service in
            your region.
          </p>
        </section>

        <div className="landing-actions">
          <label className="landing-agree" htmlFor={agreeId}>
            <input
              id={agreeId}
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
            />
            <span>I have read and agree to the privacy notes and limitations above.</span>
          </label>

          <button
            type="button"
            className="btn start-session landing-cta"
            disabled={!agreed}
            onClick={onContinue}
          >
            Start session
          </button>
        </div>
      </div>
    </div>
  );
}
