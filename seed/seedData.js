import mongoose from "mongoose";
import dotenv from "dotenv";
import Doctor from "../models/Doctor.js";
import LabTest from "../models/LabTest.js";
import Pharmacy from "../models/Pharmacy.js";

dotenv.config();

const specs = ["Cardiologist", "Dermatologist", "Pediatrician", "Neurologist", "Orthopedic", "Gynecologist", "Dentist", "ENT", "General Physician"];
const firstNames = ["Arjun", "Priya", "Rahul", "Anita", "Vikram", "Sneha", "Karan", "Divya", "Rohan"];
const lastNames = ["Sharma", "Patel", "Kumar", "Reddy", "Iyer"];

const doctors = Array.from({ length: 18 }, (_, i) => {
  const isMale = i % 2 === 0;
  return {
    name: "Dr. " + firstNames[i % firstNames.length] + " " + lastNames[i % lastNames.length],
    specialization: specs[i % specs.length],
    experience: 3 + (i % 15),
    fee: 300 + (i % 7) * 100,
    available: i % 4 !== 0,
    gender: isMale ? "Male" : "Female",
    image: isMale
      ? `https://randomuser.me/api/portraits/men/${(i % 50) + 1}.jpg`
      : `https://randomuser.me/api/portraits/women/${(i % 50) + 1}.jpg`,
    rating: +(4 + Math.random()).toFixed(1),
  };
});

const labTests = [
  { name: "Blood Test", price: 299, description: "Complete blood profile analysis", image: "🩸", homeCollection: true },
  { name: "Full Body Checkup", price: 1999, description: "Comprehensive 80+ parameters", image: "🏥", homeCollection: true },
  { name: "Creatinine Test", price: 199, description: "Kidney function assessment", image: "💧", homeCollection: true },
  { name: "CBC Test", price: 249, description: "Complete blood count screening", image: "🧪", homeCollection: true },
  { name: "Thyroid Test", price: 499, description: "TSH, T3, T4 hormone test", image: "🦋", homeCollection: true },
  { name: "Diabetes Test", price: 349, description: "HbA1c & glucose monitoring", image: "🍬", homeCollection: true },
];

const pharmacyItems = [
  { name: "Paracetamol 500mg", category: "Tablets", price: 35, quantity: 100, description: "Fever & pain relief", image: "💊" },
  { name: "Amoxicillin 250mg", category: "Tablets", price: 120, quantity: 50, description: "Antibiotic for infections", image: "💊" },
  { name: "Cough Syrup", category: "Syrup", price: 85, quantity: 40, description: "Soothes cough & throat irritation", image: "🍯" },
  { name: "Vitamin D Drops", category: "Syrup", price: 199, quantity: 30, description: "Daily vitamin D supplement", image: "🍯" },
  { name: "Moisturizer Cream", category: "Cosmetics", price: 249, quantity: 60, description: "Daily skin moisturizer", image: "🧴" },
  { name: "Sunscreen SPF 50", category: "Cosmetics", price: 399, quantity: 45, description: "UV protection", image: "🧴" },
  { name: "Insulin Injection", category: "Medicines", price: 850, quantity: 20, description: "For diabetes management", image: "💉" },
  { name: "ORS Sachet", category: "Medicines", price: 25, quantity: 200, description: "Oral rehydration salts", image: "💧" },
];

(async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    await Doctor.deleteMany();
    await Doctor.insertMany(doctors);
    await LabTest.deleteMany();
    await LabTest.insertMany(labTests);
    await Pharmacy.deleteMany();
    await Pharmacy.insertMany(pharmacyItems);
    console.log(`✅ Seeded ${doctors.length} doctors, ${labTests.length} labs, ${pharmacyItems.length} pharmacy items`);
    process.exit(0);
  } catch (err) { console.error("❌", err.message); process.exit(1); }
})();
