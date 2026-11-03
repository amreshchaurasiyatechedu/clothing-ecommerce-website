import mongoose from 'mongoose'

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI
  if (!uri) throw new Error('MONGODB_URI is required.')
  await mongoose.connect(uri)
  console.log('Connected to MongoDB.')
  const topology = mongoose.connection.client.topology.description.type
  if (!['ReplicaSetWithPrimary', 'ReplicaSetNoPrimary', 'Sharded'].includes(topology)) {
    console.warn('MongoDB is running without replica-set transactions; checkout, payment verification, and order cancellation require a replica set.')
  }
}