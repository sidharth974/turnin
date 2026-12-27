import {
  Download,
  File as FileIcon,
  FileText,
  Image as ImageIcon,
} from "lucide-react-native";

import { ListGroup, Row } from "@/components/ui/layout";
import { IconButton, PadContext } from "@/components/ui/primitives";
import { openAttachment, type AttachmentRef } from "@/lib/api/files";
import { formatBytes } from "@/lib/format";
import { errorMessage } from "@/lib/errors";
import { useToast } from "@/providers/toast-provider";

/** Attachments with a signed-URL open/download action (fresh URL per tap, 5 minute lifetime). Flat rows, no box. */
export function AttachmentList({
  items,
}: {
  items: AttachmentRef[] | null | undefined;
}) {
  const toast = useToast();
  if (!items || items.length === 0) return null;
  const open = (a: AttachmentRef) =>
    openAttachment(a).catch((e) => toast.error(errorMessage(e)));
  return (
    <PadContext.Provider value={0}>
      <ListGroup bleed={false}>
        {items.map((a) => (
          <Row
            key={a.id}
            icon={
              a.mime.startsWith("image/")
                ? ImageIcon
                : a.mime.startsWith("text/") || a.mime === "application/pdf"
                  ? FileText
                  : FileIcon
            }
            title={a.name}
            secondary={formatBytes(a.size)}
            chevron={false}
            trailing={
              <IconButton
                icon={Download}
                label={`Open ${a.name}`}
                onPress={() => open(a)}
              />
            }
            onPress={() => open(a)}
          />
        ))}
      </ListGroup>
    </PadContext.Provider>
  );
}
