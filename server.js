const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// Database sementara untuk menyimpan status room
const rooms = {};

io.on('connection', (socket) => {
  console.log('Koneksi masuk dari client:', socket.id);

  // 1. Fitur Bikin Room (Host)
  socket.on('createRoom', ({ playerName, roomCode, settings }) => {
    rooms[roomCode] = {
      players: [{ id: socket.id, name: playerName, hp: settings.maxHp }],
      settings: settings,
      status: 'waiting', // waiting | playing
      words: [],
      currentSuffix: '',
      currentPlayerIndex: 0
    };
    socket.join(roomCode);
    console.log(`${playerName} membuat room: ${roomCode}`);
    io.to(roomCode).emit('roomUpdated', rooms[roomCode]);
  });

  // 2. Fitur Gabung Room (Join)
  socket.on('joinRoom', ({ playerName, roomCode }) => {
    const room = rooms[roomCode];
    if (room && room.status === 'waiting') {
      room.players.push({ id: socket.id, name: playerName, hp: room.settings.maxHp });
      socket.join(roomCode);
      console.log(`${playerName} gabung ke room: ${roomCode}`);
      io.to(roomCode).emit('roomUpdated', room);
    } else {
      socket.emit('errorMsg', 'Room tidak ditemukan atau game sudah mulai!');
    }
  });

  // 3. Fitur Mulai Game
  socket.on('startGame', (roomCode) => {
    if (rooms[roomCode]) {
      rooms[roomCode].status = 'playing';
      io.to(roomCode).emit('gameStarted', rooms[roomCode]);
    }
  });

  // 4. Fitur Kirim Kata
  socket.on('sendWord', ({ roomCode, word, nextSuffix }) => {
    if (rooms[roomCode]) {
      const room = rooms[roomCode];
      room.words.push(word);
      room.currentSuffix = nextSuffix;
      // Pindah giliran
      room.currentPlayerIndex = room.currentPlayerIndex === 0 ? 1 : 0;
      
      // Pancarkan data terbaru ke semua HP di room tersebut
      io.to(roomCode).emit('wordAccepted', room);
    }
  });

  // 5. Fitur Kurangi Darah (Kalau Timer Habis)
  socket.on('timeOut', (roomCode) => {
    if (rooms[roomCode]) {
      const room = rooms[roomCode];
      // Kurangi HP pemain yang sedang giliran
      room.players[room.currentPlayerIndex].hp -= 1;
      
      // Pindah giliran
      room.currentPlayerIndex = room.currentPlayerIndex === 0 ? 1 : 0;
      
      io.to(roomCode).emit('hpUpdated', room);
    }
  });

  socket.on('disconnect', () => {
    console.log('Client terputus:', socket.id);
    // (Nanti kita tambahkan logika kalau pemain tiba-tiba DC/keluar aplikasi)
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server Mabar berjalan di port ${PORT}`);
});