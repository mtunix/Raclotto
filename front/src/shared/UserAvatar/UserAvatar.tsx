import { Avatar } from "antd";
import "./UserAvatar.css";

/** What a user is shown by: their picture, or their initial on their own colour, the same everywhere. */
interface Person {
  name: string;
  color?: string | null;
  profile_picture?: string | null;
}

export function UserAvatar({ user, size = 36, className }: {
  user: Person | null | undefined;
  /** In pixels; `large` leaves it to the CSS of `className`. */
  size?: number | "large";
  className?: string;
}) {
  const picture = user?.profile_picture;
  return (
    <Avatar
      size={size}
      src={picture}
      style={picture ? undefined : { backgroundColor: user?.color ?? undefined }}
      className={`user-avatar ${className ?? ""}`}
    >
      {user?.name.charAt(0).toUpperCase() || "?"}
    </Avatar>
  );
}
