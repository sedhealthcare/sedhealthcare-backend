import Doctor from "../models/Doctor.js";

export const getDoctors = async (req, res) => {
  const { search, specialization, available, sort } = req.query;
  const q = {};
  if (search) q.name = { $regex: search, $options: "i" };
  if (specialization && specialization !== "All") q.specialization = specialization;
  if (available === "true") q.available = true;
  let query = Doctor.find(q);
  if (sort === "fee") query = query.sort({ fee: 1 });
  if (sort === "experience") query = query.sort({ experience: -1 });
  if (sort === "rating") query = query.sort({ rating: -1 });
  res.json(await query);
};

export const getDoctor = async (req, res) => {
  const doctor = await Doctor.findById(req.params.id);
  if (!doctor) return res.status(404).json({ message: "Not found" });
  res.json(doctor);
};

export const createDoctor = async (req, res) => res.status(201).json(await Doctor.create(req.body));
export const updateDoctor = async (req, res) => res.json(await Doctor.findByIdAndUpdate(req.params.id, req.body, { new: true }));
export const deleteDoctor = async (req, res) => { await Doctor.findByIdAndDelete(req.params.id); res.json({ message: "Deleted" }); };

export const toggleAvailability = async (req, res) => {
  const d = await Doctor.findById(req.params.id);
  d.available = !d.available;
  await d.save();
  res.json(d);
};
