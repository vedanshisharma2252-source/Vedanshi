/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Car, 
  MapPin, 
  Clock, 
  CreditCard, 
  ShieldCheck, 
  LayoutDashboard, 
  History, 
  Settings, 
  Search, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  QrCode, 
  Bot, 
  Send, 
  ChevronRight, 
  X,
  Menu,
  TrendingUp,
  Users,
  DollarSign,
  ParkingCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { GoogleGenAI } from "@google/genai";
import { cn } from './lib/utils';

// --- Types ---

type SpotStatus = 'available' | 'occupied' | 'reserved';

interface ParkingSpot {
  id: string;
  number: number;
  status: SpotStatus;
  type: 'standard' | 'ev' | 'disabled';
  pricePerHour: number;
}

interface Booking {
  id: string;
  spotId: string;
  startTime: Date;
  endTime: Date;
  vehicleNumber: string;
  totalPrice: number;
  status: 'active' | 'completed' | 'cancelled';
}

interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}

// --- Constants ---

const TOTAL_SPOTS = 40;
const HOURLY_RATE = 5.00;
const EV_RATE = 7.50;
const DISABLED_RATE = 4.00;

// --- Mock Data Generator ---

const generateInitialSpots = (): ParkingSpot[] => {
  return Array.from({ length: TOTAL_SPOTS }).map((_, i) => {
    const type = i < 5 ? 'disabled' : i < 15 ? 'ev' : 'standard';
    const status: SpotStatus = Math.random() > 0.7 ? 'occupied' : Math.random() > 0.9 ? 'reserved' : 'available';
    const price = type === 'ev' ? EV_RATE : type === 'disabled' ? DISABLED_RATE : HOURLY_RATE;
    return {
      id: `spot-${i + 1}`,
      number: i + 1,
      status,
      type,
      pricePerHour: price,
    };
  });
};

// --- Components ---

const Badge = ({ children, className }: { children: React.ReactNode; className?: string }) => (
  <span className={cn("px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider", className)}>
    {children}
  </span>
);

const Card = ({ children, className, title, subtitle, icon: Icon }: { children: React.ReactNode; className?: string; title?: string; subtitle?: string; icon?: any }) => (
  <div className={cn("bg-white/80 backdrop-blur-xl border border-slate-200/60 rounded-3xl p-6 shadow-sm", className)}>
    {(title || Icon) && (
      <div className="flex items-center justify-between mb-6">
        <div>
          {title && <h3 className="text-lg font-bold text-slate-900 tracking-tight">{title}</h3>}
          {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
        </div>
        {Icon && (
          <div className="p-2.5 bg-slate-50 rounded-2xl">
            <Icon className="w-5 h-5 text-slate-600" />
          </div>
        )}
      </div>
    )}
    {children}
  </div>
);

export default function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'map' | 'bookings' | 'ai'>('dashboard');
  const [spots, setSpots] = useState<ParkingSpot[]>(generateInitialSpots());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [selectedSpot, setSelectedSpot] = useState<ParkingSpot | null>(null);
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [duration, setDuration] = useState(1);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { role: 'model', text: "Hello! I'm your Smart Parking Assistant. How can I help you find a spot today?" }
  ]);
  const [userInput, setUserInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // --- AI Logic ---

  const ai = useMemo(() => new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' }), []);

  const handleSendMessage = async () => {
    if (!userInput.trim()) return;

    const newUserMessage: ChatMessage = { role: 'user', text: userInput };
    setChatMessages(prev => [...prev, newUserMessage]);
    setUserInput('');
    setIsTyping(true);

    try {
      const availableSpots = spots.filter(s => s.status === 'available');
      const systemPrompt = `
        You are a Smart Parking Assistant. 
        Current Parking Lot Status:
        - Total Spots: ${TOTAL_SPOTS}
        - Available: ${availableSpots.length}
        - Occupied: ${spots.filter(s => s.status === 'occupied').length}
        - Reserved: ${spots.filter(s => s.status === 'reserved').length}
        - EV Charging Spots Available: ${availableSpots.filter(s => s.type === 'ev').length}
        - Disabled Spots Available: ${availableSpots.filter(s => s.type === 'disabled').length}
        - Standard Rate: $${HOURLY_RATE}/hr
        - EV Rate: $${EV_RATE}/hr
        
        Help the user find a spot, calculate costs, or explain features. Keep responses concise and helpful.
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [...chatMessages.map(m => ({ role: m.role, parts: [{ text: m.text }] })), { role: 'user', parts: [{ text: userInput }] }],
        config: { systemInstruction: systemPrompt }
      });

      setChatMessages(prev => [...prev, { role: 'model', text: response.text || "I'm sorry, I couldn't process that." }]);
    } catch (error) {
      console.error("AI Error:", error);
      setChatMessages(prev => [...prev, { role: 'model', text: "I'm having trouble connecting right now. Please try again later." }]);
    } finally {
      setIsTyping(false);
    }
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isTyping]);

  // --- Booking Logic ---

  const handleBookSpot = () => {
    if (!selectedSpot || !vehicleNumber) return;

    const newBooking: Booking = {
      id: `book-${Date.now()}`,
      spotId: selectedSpot.id,
      startTime: new Date(),
      endTime: new Date(Date.now() + duration * 60 * 60 * 1000),
      vehicleNumber,
      totalPrice: selectedSpot.pricePerHour * duration,
      status: 'active',
    };

    setBookings(prev => [newBooking, ...prev]);
    setSpots(prev => prev.map(s => s.id === selectedSpot.id ? { ...s, status: 'reserved' } : s));
    setIsBookingModalOpen(false);
    setSelectedSpot(null);
    setVehicleNumber('');
    setDuration(1);
  };

  // --- Stats ---

  const stats = useMemo(() => {
    const occupied = spots.filter(s => s.status === 'occupied').length;
    const reserved = spots.filter(s => s.status === 'reserved').length;
    const totalOccupancy = ((occupied + reserved) / TOTAL_SPOTS) * 100;
    const revenue = bookings.reduce((acc, b) => acc + b.totalPrice, 0);
    return {
      occupancy: totalOccupancy.toFixed(1),
      available: TOTAL_SPOTS - (occupied + reserved),
      revenue: revenue.toFixed(2),
      activeBookings: bookings.filter(b => b.status === 'active').length
    };
  }, [spots, bookings]);

  // --- Render Helpers ---

  const renderDashboard = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card title="Occupancy" icon={TrendingUp} className="bg-blue-50/50">
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-blue-600">{stats.occupancy}%</span>
            <span className="text-sm text-blue-400 mb-1">of capacity</span>
          </div>
        </Card>
        <Card title="Available Spots" icon={ParkingCircle} className="bg-emerald-50/50">
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-emerald-600">{stats.available}</span>
            <span className="text-sm text-emerald-400 mb-1">spots left</span>
          </div>
        </Card>
        <Card title="Active Bookings" icon={Users} className="bg-purple-50/50">
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-purple-600">{stats.activeBookings}</span>
            <span className="text-sm text-purple-400 mb-1">current</span>
          </div>
        </Card>
        <Card title="Total Revenue" icon={DollarSign} className="bg-amber-50/50">
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-amber-600">${stats.revenue}</span>
            <span className="text-sm text-amber-400 mb-1">today</span>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card title="Quick Actions" className="lg:col-span-1">
          <div className="space-y-3">
            <button 
              onClick={() => setActiveTab('map')}
              className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 rounded-2xl transition-colors group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white rounded-xl shadow-sm">
                  <MapPin className="w-5 h-5 text-blue-600" />
                </div>
                <div className="text-left">
                  <p className="font-semibold text-slate-900">Find a Spot</p>
                  <p className="text-xs text-slate-500">View real-time map</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-slate-600 transition-colors" />
            </button>
            <button 
              onClick={() => setActiveTab('ai')}
              className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 rounded-2xl transition-colors group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white rounded-xl shadow-sm">
                  <Bot className="w-5 h-5 text-purple-600" />
                </div>
                <div className="text-left">
                  <p className="font-semibold text-slate-900">AI Assistant</p>
                  <p className="text-xs text-slate-500">Get smart help</p>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-slate-600 transition-colors" />
            </button>
          </div>
        </Card>

        <Card title="Recent Bookings" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="text-xs text-slate-400 uppercase tracking-wider">
                  <th className="pb-4 font-medium">Vehicle</th>
                  <th className="pb-4 font-medium">Spot</th>
                  <th className="pb-4 font-medium">Duration</th>
                  <th className="pb-4 font-medium">Status</th>
                  <th className="pb-4 font-medium text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400 italic">No recent bookings</td>
                  </tr>
                ) : (
                  bookings.slice(0, 5).map((booking) => (
                    <tr key={booking.id} className="group">
                      <td className="py-4">
                        <div className="flex items-center gap-3">
                          <div className="p-2 bg-slate-50 rounded-lg">
                            <Car className="w-4 h-4 text-slate-600" />
                          </div>
                          <span className="font-medium text-slate-900">{booking.vehicleNumber}</span>
                        </div>
                      </td>
                      <td className="py-4 text-slate-600">Spot {booking.spotId.split('-')[1]}</td>
                      <td className="py-4 text-slate-600">
                        <div className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{Math.round((booking.endTime.getTime() - booking.startTime.getTime()) / (1000 * 60 * 60))}h</span>
                        </div>
                      </td>
                      <td className="py-4">
                        <Badge className={booking.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}>
                          {booking.status}
                        </Badge>
                      </td>
                      <td className="py-4 text-right font-semibold text-slate-900">${booking.totalPrice.toFixed(2)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );

  const renderMap = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Parking Map</h2>
          <p className="text-slate-500">Select an available spot to book</p>
        </div>
        <div className="flex gap-4">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-emerald-500 rounded-full" />
            <span className="text-xs text-slate-600">Available</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-slate-300 rounded-full" />
            <span className="text-xs text-slate-600">Occupied</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-purple-500 rounded-full" />
            <span className="text-xs text-slate-600">Reserved</span>
          </div>
        </div>
      </div>

      <Card className="p-8">
        <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-4">
          {spots.map((spot) => (
            <motion.button
              key={spot.id}
              whileHover={{ scale: spot.status === 'available' ? 1.05 : 1 }}
              whileTap={{ scale: spot.status === 'available' ? 0.95 : 1 }}
              onClick={() => {
                if (spot.status === 'available') {
                  setSelectedSpot(spot);
                  setIsBookingModalOpen(true);
                }
              }}
              className={cn(
                "relative aspect-square rounded-2xl flex flex-col items-center justify-center transition-all border-2",
                spot.status === 'available' 
                  ? "bg-emerald-50 border-emerald-200 hover:border-emerald-400 cursor-pointer" 
                  : spot.status === 'occupied'
                  ? "bg-slate-100 border-slate-200 cursor-not-allowed"
                  : "bg-purple-50 border-purple-200 cursor-not-allowed"
              )}
            >
              <span className={cn(
                "text-xs font-bold mb-1",
                spot.status === 'available' ? "text-emerald-700" : spot.status === 'occupied' ? "text-slate-400" : "text-purple-700"
              )}>
                {spot.number}
              </span>
              {spot.status === 'occupied' || spot.status === 'reserved' ? (
                <Car className={cn("w-5 h-5", spot.status === 'occupied' ? "text-slate-300" : "text-purple-300")} />
              ) : (
                <div className="text-[10px] font-medium text-emerald-600">${spot.pricePerHour}/h</div>
              )}
              {spot.type === 'ev' && (
                <div className="absolute -top-1 -right-1 bg-blue-500 text-white p-0.5 rounded-full">
                  <TrendingUp className="w-2.5 h-2.5" />
                </div>
              )}
              {spot.type === 'disabled' && (
                <div className="absolute -top-1 -right-1 bg-amber-500 text-white p-0.5 rounded-full">
                  <Users className="w-2.5 h-2.5" />
                </div>
              )}
            </motion.button>
          ))}
        </div>
      </Card>
    </div>
  );

  const renderAI = () => (
    <div className="h-[calc(100vh-200px)] flex flex-col">
      <Card className="flex-1 flex flex-col p-0 overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex items-center gap-3">
          <div className="p-2 bg-purple-600 rounded-xl">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900">Parking Assistant</h3>
            <p className="text-xs text-emerald-600 flex items-center gap-1">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
              Online & Ready
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {chatMessages.map((msg, i) => (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={i}
              className={cn(
                "flex max-w-[80%] flex-col",
                msg.role === 'user' ? "ml-auto items-end" : "items-start"
              )}
            >
              <div className={cn(
                "px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-sm",
                msg.role === 'user' 
                  ? "bg-blue-600 text-white rounded-tr-none" 
                  : "bg-slate-100 text-slate-800 rounded-tl-none"
              )}>
                {msg.text}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 px-1">
                {msg.role === 'user' ? 'You' : 'AI Assistant'}
              </span>
            </motion.div>
          ))}
          {isTyping && (
            <div className="flex items-start gap-2">
              <div className="bg-slate-100 px-4 py-3 rounded-2xl rounded-tl-none flex gap-1">
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" />
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                <span className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.4s]" />
              </div>
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="p-4 bg-white border-t border-slate-100">
          <form 
            onSubmit={(e) => { e.preventDefault(); handleSendMessage(); }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={userInput}
              onChange={(e) => setUserInput(e.target.value)}
              placeholder="Ask about available spots, rates, or EV charging..."
              className="flex-1 bg-slate-50 border-none rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-purple-500 outline-none transition-all"
            />
            <button 
              type="submit"
              disabled={!userInput.trim() || isTyping}
              className="p-3 bg-purple-600 text-white rounded-xl hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-lg shadow-purple-200"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </Card>
    </div>
  );

  const renderBookings = () => (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Your Bookings</h2>
          <p className="text-slate-500">Manage your active and past reservations</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {bookings.length === 0 ? (
          <div className="col-span-full py-20 text-center">
            <div className="inline-flex p-4 bg-slate-50 rounded-full mb-4">
              <History className="w-8 h-8 text-slate-300" />
            </div>
            <h3 className="text-lg font-semibold text-slate-900">No bookings yet</h3>
            <p className="text-slate-500 max-w-xs mx-auto">Start by finding a spot on the map and making your first reservation.</p>
            <button 
              onClick={() => setActiveTab('map')}
              className="mt-6 px-6 py-2.5 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-all"
            >
              Find a Spot
            </button>
          </div>
        ) : (
          bookings.map((booking) => (
            <motion.div
              layout
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              key={booking.id}
            >
              <Card className="relative overflow-hidden group">
                <div className="absolute top-0 right-0 p-4">
                  <Badge className={booking.status === 'active' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}>
                    {booking.status}
                  </Badge>
                </div>
                
                <div className="flex items-center gap-4 mb-6">
                  <div className="p-3 bg-blue-50 rounded-2xl">
                    <Car className="w-6 h-6 text-blue-600" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">{booking.vehicleNumber}</h4>
                    <p className="text-xs text-slate-500">Spot {booking.spotId.split('-')[1]}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Start Time</p>
                    <p className="text-sm font-semibold text-slate-700">{booking.startTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">End Time</p>
                    <p className="text-sm font-semibold text-slate-700">{booking.endTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-6 border-t border-slate-100">
                  <div>
                    <p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Total Paid</p>
                    <p className="text-lg font-bold text-slate-900">${booking.totalPrice.toFixed(2)}</p>
                  </div>
                  <button 
                    onClick={() => {
                      // Show QR Code logic
                    }}
                    className="p-2 bg-slate-50 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    <QrCode className="w-5 h-5 text-slate-600" />
                  </button>
                </div>

                <div className="mt-4 p-4 bg-slate-50 rounded-2xl flex items-center justify-center">
                  <QRCodeSVG value={booking.id} size={80} />
                </div>
              </Card>
            </motion.div>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900 selection:bg-blue-100 selection:text-blue-900">
      {/* Sidebar / Navigation */}
      <nav className="fixed left-0 top-0 bottom-0 w-20 md:w-64 bg-white border-r border-slate-200 z-50 flex flex-col">
        <div className="p-6 mb-8 flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-lg shadow-blue-200">
            <ParkingCircle className="w-6 h-6 text-white" />
          </div>
          <span className="hidden md:block font-black text-xl tracking-tighter text-slate-900">PARK<span className="text-blue-600">AI</span></span>
        </div>

        <div className="flex-1 px-4 space-y-2">
          {[
            { id: 'dashboard', icon: LayoutDashboard, label: 'Dashboard' },
            { id: 'map', icon: MapPin, label: 'Parking Map' },
            { id: 'bookings', icon: History, label: 'My Bookings' },
            { id: 'ai', icon: Bot, label: 'AI Assistant' },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id as any)}
              className={cn(
                "w-full flex items-center gap-4 p-4 rounded-2xl transition-all group",
                activeTab === item.id 
                  ? "bg-blue-50 text-blue-600" 
                  : "text-slate-400 hover:bg-slate-50 hover:text-slate-600"
              )}
            >
              <item.icon className={cn("w-6 h-6", activeTab === item.id ? "text-blue-600" : "group-hover:text-slate-600")} />
              <span className="hidden md:block font-semibold">{item.label}</span>
              {activeTab === item.id && (
                <motion.div 
                  layoutId="active-tab"
                  className="hidden md:block absolute left-0 w-1 h-8 bg-blue-600 rounded-r-full"
                />
              )}
            </button>
          ))}
        </div>

        <div className="p-4 mt-auto">
          <div className="hidden md:block p-4 bg-slate-50 rounded-2xl mb-4">
            <div className="flex items-center gap-2 mb-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span className="text-xs font-bold text-slate-900">Premium Plan</span>
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed">You have unlimited reservations and priority EV charging.</p>
          </div>
          <button className="w-full flex items-center gap-4 p-4 text-slate-400 hover:text-slate-600 transition-colors">
            <Settings className="w-6 h-6" />
            <span className="hidden md:block font-semibold">Settings</span>
          </button>
        </div>
      </nav>

      {/* Main Content */}
      <main className="pl-20 md:pl-64 min-h-screen">
        <header className="sticky top-0 bg-slate-50/80 backdrop-blur-md z-40 px-8 py-6 flex items-center justify-between border-b border-slate-200/50">
          <div>
            <h1 className="text-xl font-bold text-slate-900 capitalize">{activeTab}</h1>
            <p className="text-xs text-slate-500">Welcome back, Vedanshi Sharma</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 bg-white border border-slate-200 rounded-xl px-4 py-2 shadow-sm">
              <Search className="w-4 h-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Search spots..." 
                className="bg-transparent border-none text-sm outline-none w-32 focus:w-48 transition-all"
              />
            </div>
            <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center text-white font-bold shadow-lg shadow-blue-200">
              VS
            </div>
          </div>
        </header>

        <div className="p-8 max-w-7xl mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              {activeTab === 'dashboard' && renderDashboard()}
              {activeTab === 'map' && renderMap()}
              {activeTab === 'bookings' && renderBookings()}
              {activeTab === 'ai' && renderAI()}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Booking Modal */}
      <AnimatePresence>
        {isBookingModalOpen && selectedSpot && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsBookingModalOpen(false)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-[32px] shadow-2xl overflow-hidden"
            >
              <div className="p-8">
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-2xl font-bold text-slate-900 tracking-tight">Confirm Booking</h3>
                  <button 
                    onClick={() => setIsBookingModalOpen(false)}
                    className="p-2 hover:bg-slate-100 rounded-full transition-colors"
                  >
                    <X className="w-6 h-6 text-slate-400" />
                  </button>
                </div>

                <div className="space-y-6">
                  <div className="p-4 bg-blue-50 rounded-2xl flex items-center gap-4">
                    <div className="p-3 bg-white rounded-xl shadow-sm">
                      <ParkingCircle className="w-6 h-6 text-blue-600" />
                    </div>
                    <div>
                      <p className="text-xs text-blue-600 font-bold uppercase tracking-wider">Selected Spot</p>
                      <p className="text-lg font-bold text-slate-900">Spot {selectedSpot.number} ({selectedSpot.type})</p>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Vehicle Number</label>
                      <div className="relative">
                        <Car className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                        <input
                          type="text"
                          value={vehicleNumber}
                          onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                          placeholder="ABC-1234"
                          className="w-full bg-slate-50 border-2 border-transparent focus:border-blue-500 rounded-2xl pl-12 pr-4 py-4 font-bold text-slate-900 outline-none transition-all"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Duration (Hours)</label>
                      <div className="flex gap-2">
                        {[1, 2, 4, 8, 24].map((h) => (
                          <button
                            key={h}
                            onClick={() => setDuration(h)}
                            className={cn(
                              "flex-1 py-3 rounded-xl font-bold transition-all",
                              duration === h 
                                ? "bg-blue-600 text-white shadow-lg shadow-blue-200" 
                                : "bg-slate-50 text-slate-600 hover:bg-slate-100"
                            )}
                          >
                            {h}h
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="pt-6 border-t border-slate-100">
                    <div className="flex items-center justify-between mb-6">
                      <div>
                        <p className="text-xs text-slate-500 font-medium">Total Amount</p>
                        <p className="text-3xl font-black text-slate-900">${(selectedSpot.pricePerHour * duration).toFixed(2)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-emerald-600 font-bold">Includes Taxes</p>
                        <p className="text-[10px] text-slate-400">Secure Payment</p>
                      </div>
                    </div>

                    <button
                      onClick={handleBookSpot}
                      disabled={!vehicleNumber}
                      className="w-full py-4 bg-blue-600 text-white rounded-2xl font-bold text-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-xl shadow-blue-200 flex items-center justify-center gap-2"
                    >
                      Confirm & Pay
                      <ArrowRight className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
