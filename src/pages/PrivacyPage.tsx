export function PrivacyPage() {
  return (
    <div className="static-doc-page">
      <article className="static-doc">
        <h1 className="static-doc-title">Privacy</h1>

        <ul className="static-doc-list">
          <li>
            <strong>No cloud storage.</strong> Your session is not uploaded or saved on our servers; inference and painting
            run in your browser.
          </li>
          <li>
            <strong>No accounts.</strong> There is no sign-up or login, and we do not collect personal profiles or
            identifiers through this app.
          </li>
          <li>
            <strong>No IP logging.</strong> We do not retain visitor IP addresses for EmoPaint.
          </li>
          <li>
            <strong>Keep your own copy.</strong> If you want a record for journaling or personal archives, download or save
            your image yourself — we do not keep a copy for you.
          </li>
        </ul>

        <h2 className="static-doc-h2">EmoWall</h2>
        <p>
          Images you choose to keep appear only in <strong>local browser storage</strong> on your device (IndexedDB). They
          are not uploaded by this app. The gallery shows pictures only — no captions, names, or timestamps in the
          interface.
        </p>

        <h2 className="static-doc-h2">Third-party assets</h2>
        <p>
          The MediaPipe model and WASM may load from CDNs when you run the app; see the Read Me for details and deployment
          notes.
        </p>
      </article>
    </div>
  );
}
