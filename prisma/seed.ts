import { PrismaClient } from '@prisma/client'
import bcrypt from 'bcrypt'

const prisma = new PrismaClient()

async function main() {
  const passwordHash = await bcrypt.hash('csfa@123', 10)

  const users = [
    {
      firstName: 'Diogo',
      lastName: 'Nunes',
      email: 'diogo@colsaofranciso.com.br',
      password: passwordHash,
      role: 'TI',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
    {
      firstName: 'Cloves',
      lastName: 'Neto',
      email: 'cvr.neto20@gmail.com',
      password: passwordHash,
      role: 'TI',
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    }
  ]

  for (const user of users) {
    const existingUser = await prisma.user.findUnique({
      where: { email: user.email }
    })

    if (!existingUser) {
      await prisma.user.create({
        data: {
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          password: user.password,
          role: 'TI',
          status: 'ACTIVE',
          emailVerifiedAt: user.emailVerifiedAt,
        }
      })
      console.log(`User ${user.email} created.`)
    } else {
      await prisma.user.update({
        where: { email: user.email },
        data: {
          firstName: user.firstName,
          lastName: user.lastName,
          password: user.password,
          role: 'TI',
          status: 'ACTIVE',
          emailVerifiedAt: user.emailVerifiedAt,
        }
      })
      console.log(`User ${user.email} updated.`)
    }
  }
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
