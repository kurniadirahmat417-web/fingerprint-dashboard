
const express = require("express");
const mqtt = require("mqtt");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const TOPIC_ATTENDANCE = "rahmat/absensi/attendance";
const TOPIC_COMMAND = "rahmat/absensi/command";
const TOPIC_STATUS = "rahmat/absensi/status";

const client = mqtt.connect("mqtt://broker.emqx.io:1883", {
  clientId: "dashboard_absensi_" +
    Math.random().toString(16).slice(2),
  clean: true,
  reconnectPeriod: 5000
});

let deviceStatus = { status: "offline" };
let attendanceHistory = [];

client.on("connect", () => {
  console.log("[MQTT] Dashboard terhubung!");

  client.subscribe([
    TOPIC_ATTENDANCE,
    TOPIC_STATUS
  ]);
});

client.on("error", (err) => {
  console.error("[MQTT]", err.message);
});

client.on("message", (topic, message) => {
  try {
    const data = JSON.parse(message.toString());

    if (topic === TOPIC_STATUS) {
      deviceStatus = data;
      console.log("[STATUS]", data);
    }

    if (topic === TOPIC_ATTENDANCE) {
      console.log("[ABSENSI]", data);

      if (data.event === "SCAN_SUCCESS") {
        attendanceHistory.unshift({
          ...data,
          waktu: new Date().toLocaleString("id-ID")
        });

        attendanceHistory =
          attendanceHistory.slice(0, 100);
      }
    }
  } catch (error) {
    console.error("JSON tidak valid:", error.message);
  }
});

app.get("/api/status", (req, res) => {
  res.json(deviceStatus);
});

app.get("/api/attendance", (req, res) => {
  res.json(attendanceHistory);
});

app.post("/api/enroll", (req, res) => {
  const id = Number(req.body.id);

  if (!Number.isInteger(id) || id < 1 || id > 300) {
    return res.status(400).json({
      success: false,
      message: "ID fingerprint tidak valid"
    });
  }

  if (!client.connected) {
    return res.status(503).json({
      success: false,
      message: "MQTT belum terhubung"
    });
  }

  client.publish(
    TOPIC_COMMAND,
    JSON.stringify({
      action: "START_ENROLL",
      id: id
    }),
    { qos: 1 }
  );

  res.json({
    success: true,
    message: "Perintah enrollment dikirim"
  });
});

app.post("/api/delete", (req, res) => {
  const id = Number(req.body.id);

  if (!Number.isInteger(id) || id < 1 || id > 300) {
    return res.status(400).json({
      success: false,
      message: "ID fingerprint tidak valid"
    });
  }

  if (!client.connected) {
    return res.status(503).json({
      success: false,
      message: "MQTT belum terhubung"
    });
  }

  client.publish(
    TOPIC_COMMAND,
    JSON.stringify({
      action: "DELETE_ID",
      id: id
    }),
    { qos: 1 }
  );

  res.json({
    success: true,
    message: "Perintah hapus dikirim"
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("--------------------------------");
  console.log("DASHBOARD FINGERPRINT AKTIF");
  console.log("http://localhost:" + PORT);
  console.log("--------------------------------");
});
