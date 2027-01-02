import API from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { FormModal } from "../ui";
import { PRIORITIES } from "./complaintOptions";

export default function EditComplaint({ complaint, onClose, onSaved }) {
  const toast = useToast();
  return (
    <FormModal
      title={`Edit ${complaint.complaintNo || "complaint"}`}
      onClose={onClose}
      values={complaint}
      fields={[
        { name: "title", label: "Title", required: true, full: true },
        { name: "description", label: "Description", type: "textarea", required: true },
        { name: "priority", label: "Priority", type: "select", options: PRIORITIES },
      ]}
      onSubmit={async ({ title, description, priority }) => {
        // Always addressed by the complaint's own id, never by flat number.
        await API.patch(`/complaints/${complaint._id}`, { title, description, priority });
        toast.success("Complaint updated");
        onSaved();
        onClose();
      }}
    />
  );
}
