import jwt from "jsonwebtoken";
import User from "../models/User.js";
import Admin from "../models/Admin.js";

const OTP = "123456";

export const sendOtp = (req, res) => {
  const { mobile } = req.body;
  if (!mobile || mobile.length < 10) return res.status(400).json({ message: "Invalid mobile" });
  res.json({ message: "OTP sent successfully", otp: OTP });
};

export const verifyOtp = async (req, res) => {
  const { mobile, otp } = req.body;
  if (otp !== OTP) return res.status(400).json({ message: "Invalid OTP" });
  let user = await User.findOne({ mobile });
  if (!user) user = await User.create({ mobile });
  const token = jwt.sign({ id: user._id, mobile, role: "user" }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user });
};

export const adminLogin = async (req, res) => {
  const { mobile, otp } = req.body;
  if (otp !== OTP) return res.status(400).json({ message: "Invalid OTP" });
  let admin = await Admin.findOne({ mobile });
  if (!admin) admin = await Admin.create({ mobile });
  const token = jwt.sign({ id: admin._id, mobile, role: "admin" }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.json({ token, user: admin });
};
