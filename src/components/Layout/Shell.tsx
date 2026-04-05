import { useEffect } from "react";
import { Outlet } from "react-router-dom";
import { invoke } from "@tauri-apps/api/core";
import { Sidebar } from "./Sidebar";
import styles from "./Shell.module.css";

export function Shell() {
  useEffect(() => {
    invoke("setup_regista_dir").catch((err) => {
      console.error("Failed to initialize ~/Regista/ directory:", err);
    });
  }, []);

  return (
    <div className={styles.shell}>
      <Sidebar />
      <main className={styles.content}>
        <Outlet />
      </main>
    </div>
  );
}
