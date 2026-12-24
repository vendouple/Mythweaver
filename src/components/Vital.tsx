/** Health. What was just lost stays pale for a moment before it drains, so a blow can be read from the couch. */
export default function Vital({ hp, foe }: { hp: { value: number; maxValue: number }; foe?: boolean }) {
  const share = Math.max(0, Math.min(1, hp.value / Math.max(hp.maxValue, 1)));
  const fill = { transform: `scaleX(${share})` };
  return (
    <span className={`vital ${foe ? "is-foe" : share <= 0.25 ? "is-grave" : share <= 0.5 ? "is-worn" : ""}`} role="meter" aria-label="Health" aria-valuemin={0} aria-valuemax={hp.maxValue} aria-valuenow={hp.value}>
      <span className="vital-track"><i className="vital-lost" style={fill} /><i className="vital-fill" style={fill} /></span>
      <span className="vital-count"><b>{hp.value}</b>/{hp.maxValue}</span>
    </span>
  );
}
