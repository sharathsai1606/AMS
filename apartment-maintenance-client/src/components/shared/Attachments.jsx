import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import API, { download } from "../../api/axios";

/** Files are private, so images are fetched with the session and shown from memory. */
function Thumbnail({ file }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let url = "";
    let current = true;
    API.get(`/documents/${file._id}/download`, { responseType: "blob" })
      .then((res) => {
        if (!current) return;
        url = URL.createObjectURL(res.data);
        setSrc(url);
      })
      .catch(() => {});
    return () => {
      current = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file._id]);
  return src ? <img className="thumb" src={src} alt={file.originalName} /> : <span className="thumb" />;
}

export default function Attachments({ files, title = "Attachments" }) {
  if (!files?.length) return null;
  return (
    <div className="stack">
      <h3>{title}</h3>
      <div className="thumbs">
        {files.map((file) => (
          <button type="button" key={file._id} className="link-btn file-chip" onClick={() => download(`/documents/${file._id}/download`, file.originalName)}>
            {file.mimeType?.startsWith("image/") ? <Thumbnail file={file} /> : <FileText size={18} />}
            <Download size={14} aria-label={`Download ${file.originalName}`} />
          </button>
        ))}
      </div>
    </div>
  );
}
