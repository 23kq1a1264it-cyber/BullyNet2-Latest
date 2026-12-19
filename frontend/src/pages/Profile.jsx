
import { useEffect, useState } from "react";
import { apiRequest } from "../api";
import "./Profile.css";

export default function Profile() {
  const [profile, setProfile] = useState({
    full_name: "",
    email: "",
    username: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [passwords, setPasswords] = useState({
    current_password: "",
    new_password: "",
    confirm_password: "",
  });

  const [passwordMessage, setPasswordMessage] = useState("");
  const [passwordError, setPasswordError] = useState("");

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    try {
      const data = await apiRequest("/user/profile");
      setProfile(data.user);
    } catch (err) {
      setError(err.message || "Unable to load profile.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");

    try {
      const data = await apiRequest("/user/profile", {
        method: "PUT",
        body: JSON.stringify({
          full_name: profile.full_name,
          email: profile.email,
        }),
      });

      setProfile(data.user);
      setMessage("Profile updated successfully!");
    } catch (err) {
      setError(err.message || "Profile update failed.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePasswordChange(e) {
    e.preventDefault();

    setChangingPassword(true);
    setPasswordMessage("");
    setPasswordError("");

    if (passwords.new_password.length < 8) {
      setPasswordError("New password must be at least 8 characters.");
      setChangingPassword(false);
      return;
    }

    if (passwords.new_password !== passwords.confirm_password) {
      setPasswordError("New passwords do not match.");
      setChangingPassword(false);
      return;
    }

    try {
      const data = await apiRequest("/user/change-password", {
        method: "POST",
        body: JSON.stringify(passwords),
      });

      setPasswordMessage(
        data.message || "Password changed successfully!"
      );

      setPasswords({
        current_password: "",
        new_password: "",
        confirm_password: "",
      });
    } catch (err) {
      setPasswordError(
        err.message || "Unable to change password."
      );
    } finally {
      setChangingPassword(false);
    }
  }

  if (loading) {
    return <div className="profile-page">Loading profile...</div>;
  }

  return (
    <div className="profile-page">
      <div className="profile-heading">
        <p className="profile-eyebrow">ACCOUNT SETTINGS</p>
        <h1>My Profile</h1>
        <p>View and manage your personal information.</p>
      </div>

      {/* PROFILE INFORMATION */}
      <section className="profile-card">
        <div className="profile-avatar">
          {profile.full_name?.charAt(0)?.toUpperCase() || "U"}
        </div>

        <h2>{profile.full_name}</h2>
        <p>@{profile.username}</p>

        <form onSubmit={handleSubmit} className="profile-form">
          <label>Full Name</label>
          <input
            type="text"
            value={profile.full_name}
            maxLength={120}
            onChange={(e) =>
              setProfile({ ...profile, full_name: e.target.value })
            }
            required
          />

          <label>Email Address</label>
          <input
            type="email"
            value={profile.email}
            maxLength={150}
            onChange={(e) =>
              setProfile({ ...profile, email: e.target.value })
            }
            required
          />

          <label>Username</label>
          <input type="text" value={profile.username} disabled />

          {message && <p className="profile-success">{message}</p>}
          {error && <p className="profile-error">{error}</p>}

          <button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </section>

      {/* CHANGE PASSWORD */}
      <section className="profile-card password-card">
        <h2>Change Password</h2>
        <p>Keep your BullyNet account secure.</p>

        <form
          onSubmit={handlePasswordChange}
          className="profile-form"
        >
          <label>Current Password</label>
          <input
            type="password"
            value={passwords.current_password}
            onChange={(e) =>
              setPasswords({
                ...passwords,
                current_password: e.target.value,
              })
            }
            autoComplete="current-password"
            required
          />

          <label>New Password</label>
          <input
            type="password"
            value={passwords.new_password}
            onChange={(e) =>
              setPasswords({
                ...passwords,
                new_password: e.target.value,
              })
            }
            minLength={8}
            autoComplete="new-password"
            required
          />

          <label>Confirm New Password</label>
          <input
            type="password"
            value={passwords.confirm_password}
            onChange={(e) =>
              setPasswords({
                ...passwords,
                confirm_password: e.target.value,
              })
            }
            minLength={8}
            autoComplete="new-password"
            required
          />

          {passwordMessage && (
            <p className="profile-success">{passwordMessage}</p>
          )}

          {passwordError && (
            <p className="profile-error">{passwordError}</p>
          )}

          <button type="submit" disabled={changingPassword}>
            {changingPassword ? "Updating..." : "Update Password"}
          </button>
        </form>
      </section>
    </div>
  );
}
