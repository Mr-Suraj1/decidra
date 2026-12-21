export default function UnsupportedClaims({ claims }: { claims: string[] }) {
  return (
    <section className={claims.length ? "warning notice" : ""}>
      <h3>Unsupported claims</h3>
      {claims.length
        ? <ul>{claims.map((claim, index) => <li key={index}>{claim}</li>)}</ul>
        : <p>No unsupported claims were flagged</p>}
    </section>
  );
}
