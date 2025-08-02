 const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    name: {
      type: String,
      required: true,
    },
    flatNumber: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
    },
    phone: {
      type: String,
      required: true,
    },
    password: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['tenant', 'owner', 'admin'],
      default: 'tenant',
    },
    isVerified: { 
      type: Boolean, 
      default: false 
    },
    verificationToken: { 
      type: String, 
      default: null 
    },
    verificationTokenExpires: { 
      type: Date, 
      default: null 
    },
    resetPasswordToken: { 
       type: String,
       default: null 
    },
    resetPasswordExpires: { 
      type: Date,
      default: null 
    },


  }, { timestamps: true });
  
  module.exports = mongoose.model('User', userSchema);
  