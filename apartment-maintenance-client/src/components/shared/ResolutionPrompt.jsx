import API, { errorMessage } from "../../api/axios";
import { useToast } from "../../context/ToastContext";

/** Yes / No confirmation that an assigned complaint has actually been resolved. */
export default function ResolutionPrompt({ complaint, onDone }) {
  const toast = useToast();
  const answer = async (tenantResolution) => {
    try {
      const res = await API.patch(`/complaints/${complaint._id}/tenant-resolution`, { tenantResolution });
      toast.success(res.data.message);
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };
  return (
    <div className="actions" role="group" aria-label={`Has "${complaint.title}" been resolved?`}>
      <span className="muted">Resolved?</span>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => answer("yes")}>Yes</button>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => answer("no")}>No</button>
    </div>
  );
}
