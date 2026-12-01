import { CANCEL_REASONS } from "@/lib/cancelReason";

// Asked on both cancel screens. Helps us see whether people cancel over availability, price or something else.
export default function CancelReason({ id }: { id: string }) {
  return (
    <div className="field">
      <label htmlFor={`reason-${id}`}>Why are you cancelling?</label>
      <select id={`reason-${id}`} name="reason" required defaultValue="">
        <option value="" disabled>Choose one</option>
        {CANCEL_REASONS.map((r) => (
          <option key={r.key} value={r.key}>{r.label}</option>
        ))}
      </select>
      <label htmlFor={`note-${id}`}>Anything you&rsquo;d like us to know (optional)</label>
      <input id={`note-${id}`} name="reason_note" maxLength={300} />
    </div>
  );
}
