import { useState, useEffect, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import Navbar from "@/components/Navbar";
import SearchBar from "@/components/SearchBar";
import ProductCard from "@/components/ProductCard";
import { useAuth } from "@/context/AuthContext";
import { Product } from "@/types";
import { apiUrl } from "@/url";
import { Card } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { useIsMobile } from "@/hooks/use-mobile";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Minus, Plus, Trash2, Phone, MapPin, Mic } from "lucide-react";
import { useCart } from "@/context/CartContext";
import Sidebar from "@/components/Sidebar";

interface Retailer {
  id: number;
  name: string;
  city: string;
  phone: string;
  email: string;
  address: string;
  store_name: string;
}

const TakeOrder = () => {
  const { user, isAuthenticated } = useAuth();
    const { cart, clearCart, updateQuantity, removeFromCart, addToCart} = useCart();
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const [filteredRetailers, setFilteredRetailers] = useState<Retailer[]>([]);
    const [retailers, setRetailers] = useState<Retailer[]>([]);
    const [selectedRetailer, setSelectedRetailer] = useState<Retailer | null>(null);
    const [products, setProducts] = useState<Product[]>([]);
    const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
    const [activeTab, setActiveTab] = useState<string>("retailers");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [notes, setNotes] = useState("");
    const [isOrderConfirmOpen, setIsOrderConfirmOpen] = useState(false);

    const recognitionRef = useRef<any>(null);
    const silenceTimerRef = useRef<any>(null);
    const transcriptRef = useRef<string>('');


  // Auth protection
  useEffect(() => {
    if (!isAuthenticated) {
      navigate("/");
      return;
    }
    if (user?.role !== "dealer") {
      navigate("/home");
      return;
    }
  }, [isAuthenticated, user, navigate]);

  // 📦 Fetch retailers for this executive
  useEffect(() => {
    if (!user?.id) return;

    const fetchRetailers = async () => {
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          console.error("Unauthorized: Token not found");
          return;
        }

        const response = await fetch(`${apiUrl}/retailers?dealerid=${user.id}`, {
          headers: {
            "Authorization": `Bearer ${token}`, // ✅ Secure JWT
            "Content-Type": "application/json",
          },
        });

        if (!response.ok) throw new Error("Failed to fetch retailers");

        const data = await response.json();
        setRetailers(data);
        setFilteredRetailers(data);
      } catch (err) {
        console.error("Retailers fetch error:", err);
      }
    };

    fetchRetailers();
  }, [user?.id]);


  // Fetch products
  useEffect(() => {
  if (!user?.id) return;
  const fetchProducts = async () => {
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${apiUrl}/products?dealerid=${user.id}`, {
        headers: {
          "Authorization": `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });
      const data = await res.json();
      const formatted: Product[] = data.map((p: any) => ({
        id: p.id,
        name: p.name,
        brand: p.brand,
        model: p.model,
        price: Number(p.price),
        stock: p.stock,
        description: p.description,
        dealerid: p.dealerid,
        created_at: p.created_at,
      }));
      setProducts(formatted);
      setFilteredProducts(formatted);
    } catch (err) {
      console.error("Products fetch error:", err);
    }
  };
  fetchProducts();
}, [user?.id]);


  // Search retailers
  const handleRetailerSearch = (query: string) => {
    if (!query.trim()) {
      setFilteredRetailers(retailers);
      return;
    }
    const lowerQuery = query.toLowerCase();
    const filtered = retailers.filter(
      (r) =>
        r.name.toLowerCase().includes(lowerQuery) ||
        r.address.toLowerCase().includes(lowerQuery) ||
        r.phone.toLowerCase().includes(lowerQuery) ||
        r.store_name.toLowerCase().includes(lowerQuery)
    );
    setFilteredRetailers(filtered);
  };

  // Search products
  const handleProductSearch = (query: string) => {
    if (!query.trim()) {
      setFilteredProducts(products);
      return;
    }
    const q = query.toLowerCase();
    const filtered = products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q)
    );
    setFilteredProducts(filtered);
  };

  // Cart quantity change
  const handleQuantityChange = (productId: string, change: number, currentQty: number) => {
    const newQty = currentQty + change;
    if (newQty >= 1) updateQuantity(productId, newQty);
  };

  // Place order
  const handlePlaceOrder = async () => {
    if (!selectedRetailer) return alert("Select a Customer first!");
    if (cart.items.length === 0) return alert("Cart is empty!");

    setIsSubmitting(true);
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${apiUrl}/orders`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          retailerId: selectedRetailer.id,
          retailerName: selectedRetailer.name,
          dealerId: user?.id,
          order_by: user?.role,
          order_by_id: user?.id,
          total: cart.items.reduce((sum, i) => sum + i.product.price * i.quantity, 0),
          notes: notes || "",
          items: cart.items.map((i) => ({
            productId: i.product.id,
            quantity: i.quantity,
            price: i.product.price,
          })),
        }),
      });
      if (!res.ok) throw new Error("Failed to submit order");
      const response = await res.json();
      console.log("Order created:", response);
      clearCart();
      setIsOrderConfirmOpen(false);
      setNotes("");
      toast.success("Order submitted successfully!");
    } catch (err) {
      console.error(err);
      toast.error("Failed to submit order.");
    } finally {
      setIsSubmitting(false);
    }
  };


  // ===============================
// 🎤 VOICE ORDER – FINAL VERSION
// ===============================

let mediaRecorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let micStream: MediaStream | null = null;
let audioContext: AudioContext | null = null;
let analyser: AnalyserNode | null = null;

let silenceStart: number | null = null;
let recordingStartTime = 0;

// 🔥 Tuned & stable values
const SILENCE_RMS_THRESHOLD = 0.01;   // real silence
const SILENCE_DURATION = 5000;        // 5 seconds
const MAX_RECORDING_TIME = 30000;     // 30 sec hard stop

const handleVoiceCommand = async () => {
  try {
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true });

    mediaRecorder = new MediaRecorder(micStream, {
      mimeType: "audio/webm;codecs=opus",
    });

    chunks = [];
    silenceStart = null;
    recordingStartTime = Date.now();

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    mediaRecorder.onstop = async () => {
      const blob = new Blob(chunks, { type: "audio/webm" });

      console.log("🎧 Audio size (bytes):", blob.size);
      console.log("🎧 Audio type:", blob.type);

      if (blob.size < 15000) {
        toast.error("❌ Audio too short / silent");
        cleanupAudio();
        return;
      }

      await sendAudioToServer(blob);
      cleanupAudio();
    };

    mediaRecorder.start();
    toast.info("🎤 Listening… speak your order");

    // 🔊 Audio analysis (RMS-based silence detection)
    audioContext = new AudioContext();
    await audioContext.resume();

    const source = audioContext.createMediaStreamSource(micStream);
    analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);

    detectSilence();
  } catch (err) {
    console.error(err);
    toast.error("Microphone access failed");
    cleanupAudio();
  }
};

const detectSilence = () => {
  if (!analyser || !mediaRecorder || mediaRecorder.state !== "recording") return;

  const bufferLength = analyser.fftSize;
  const data = new Float32Array(bufferLength);
  analyser.getFloatTimeDomainData(data);

  // 🔥 RMS calculation (correct silence detection)
  let sumSquares = 0;
  for (let i = 0; i < bufferLength; i++) {
    sumSquares += data[i] * data[i];
  }
  const rms = Math.sqrt(sumSquares / bufferLength);

  const now = Date.now();

  // 🛑 Silence logic
  if (rms < SILENCE_RMS_THRESHOLD) {
    if (!silenceStart) silenceStart = now;

    if (now - silenceStart >= SILENCE_DURATION) {
      console.log("🛑 Silence detected → stopping");
      mediaRecorder.stop();
      return;
    }
  } else {
    silenceStart = null; // user speaking again
  }

  // ⛔ HARD FAILSAFE
  if (now - recordingStartTime >= MAX_RECORDING_TIME) {
    console.log("⏹ Max recording time reached");
    mediaRecorder.stop();
    return;
  }

  requestAnimationFrame(detectSilence);
};

const cleanupAudio = () => {
  if (micStream) {
    micStream.getTracks().forEach((t) => t.stop());
    micStream = null;
  }

  if (audioContext) {
    audioContext.close();
    audioContext = null;
  }

  analyser = null;
  mediaRecorder = null;
};

// ===============================
// 📤 SEND AUDIO TO WHISPER
// ===============================

const sendAudioToServer = async (audioBlob: Blob) => {
  const formData = new FormData();
  formData.append("audio", audioBlob);

  const res = await fetch(`${apiUrl}/voice/transcribe`, {
    method: "POST",
    body: formData,
  });

  const data = await res.json();
  console.log("🧠 Whisper response:", data);

  if (data.text && data.text.trim()) {
    processVoiceOrder(data.text);
  } else {
    toast.error("❌ Unable to recognize speech");
  }
};

// ===============================
// 🔢 NUMBER NORMALIZATION
// ===============================



const normalizeNumbers = (text: string): string => {
  const map: Record<string, number> = {
    one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  };

  return text.replace(
    /\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/g,
    (m) => map[m].toString()
  );
};

// ===============================
// 🛒 PROCESS VOICE ORDER
// ===============================

const processVoiceOrder = (spokenText: string) => {
  console.log("🧠 Whisper text:", spokenText);

  const cleaned = normalizeNumbers(spokenText)
    .toLowerCase()
    .replace(/[^a-z0-9, ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const parts = cleaned.split(/,| and /);
  let addedCount = 0;

  parts.forEach((part) => {
    const qtyMatch = part.match(/\b(\d{1,2})\b\s*(piece|pieces|qty|quantity)?/);
    const quantity = qtyMatch ? Number(qtyMatch[1]) : 1;

    const product =
      products.find(
        (p) =>
          part.includes(p.brand.toLowerCase()) &&
          part.includes(p.model.toLowerCase())
      ) ||
      products.find((p) => part.includes(p.name.toLowerCase()));

    if (!product) return;

    const cartItem = cart.items.find(
      (i: any) => i.product.id === product.id
    );

    if (cartItem) {
      updateQuantity(product.id, cartItem.quantity + quantity);
    } else {
      addToCart(product, quantity);
    }

    addedCount++;
  });

  addedCount
    ? toast.success(`✅ Added ${addedCount} products`)
    : toast.error("❌ No matching products found");
};



  return (

    <div className="flex h-screen overflow-hidden">
      <div className="w-64 fixed top-0 left-0 h-full">
        <Sidebar />
      </div>

      <div className="flex-1 ml-64 flex flex-col">
        <Navbar />
      <div className="flex-1 overflow-y-auto">
          <div className="container mx-auto px-4 mt-4">
            <div className="container mx-auto px-4 py-6">
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                {isMobile ? (
                  <ScrollArea className="w-full pb-2">
                    <TabsList className="flex w-max">
                      <TabsTrigger value="retailers">Customers</TabsTrigger>
                      <TabsTrigger value="order">Create Order</TabsTrigger>
                    </TabsList>
                  </ScrollArea>
                ) : (
                  <TabsList className="mb-4">
                    <TabsTrigger value="retailers">Customers</TabsTrigger>
                    <TabsTrigger value="order">Create Order</TabsTrigger>
                  </TabsList>
                  
                )}

                {/* Customers Tab */}
                <TabsContent value="retailers">
                  <h2 className="text-2xl font-bold mb-4">Customers</h2>
                  <SearchBar onSearch={handleRetailerSearch} />
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {filteredRetailers.map((r) => (
                      <Card
                        key={r.id}
                        onClick={() => setSelectedRetailer(r)}
                        className={`relative p-4 cursor-pointer transition ${
                          selectedRetailer?.id === r.id ? "border-blue-500 shadow-lg" : "hover:shadow"
                        }`}
                      >
                        <div className="flex justify-between items-center">
                          <div>
                            <p className="font-semibold">{r.store_name}</p>
                            <p className="text-sm text-gray-500">{r.name} ({r.phone})</p>
                            <p className="text-sm text-gray-500">{r.address}</p>
                          </div>
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation(); // prevent card click
                                setSelectedRetailer(r); // select retailer if needed
                                setActiveTab('order'); // switch to order tab
                              }}
                              className="bg-blue-500 text-white px-3 py-1 rounded hover:bg-blue-600 transition"
                            >
                              Create Order
                            </button>

                            <a
                              href={`tel:${r.phone}`}
                              onClick={(e) => e.stopPropagation()}
                              className="sm:hidden flex items-center justify-center bg-blue-500 text-white rounded-full p-2 hover:bg-blue-600 transition"
                            >
                              <Phone size={18} />
                            </a>
                            <a
                              href={`https://www.google.com/maps?q=${encodeURIComponent(r.address)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center justify-center bg-green-500 text-white rounded-full p-2 hover:bg-green-600 transition"
                            >
                              <MapPin size={18} />
                            </a>
                          </div>

                        </div>
                      </Card>
                    ))}
                  </div>
                </TabsContent>

                {/* Order Tab */}
                <TabsContent value="order">
                  <h2 className="text-2xl font-bold mb-4">Create Order</h2>

                  {!selectedRetailer ? (
                    <p className="text-red-500 mb-6">
                      Please select a customer from the "Customers" tab first.
                    </p>
                  ) : (
                    <div className="mb-6 bg-white p-4 rounded-md shadow-sm">
                      <h3 className="font-semibold text-lg">Customer: {selectedRetailer.store_name}</h3>
                      <p className="text-gray-500 text-sm">{selectedRetailer.city}</p>
                    </div>
                  )}

                  <div className="flex">
                    
                    <div className="">
                      <SearchBar onSearch={handleProductSearch} />
                    </div>

                    <div className="flex-1">
                      <Button
                      onClick={handleVoiceCommand}
                      variant="outline"
                      className="h-10 w-10 items-center justify-center"
                      title="Voice Order"
                    >
                      <Mic size={20} />
                    </Button>
                    </div>
                    
                  </div>


                  <div className="flex flex-col space-y-2 mt-4">
                    {filteredProducts.length > 0 ? (
                      filteredProducts.map((p) => <ProductCard key={p.id} product={p} />)
                    ) : (
                      <p className="text-center py-8 text-gray-500">No products found.</p>
                    )}
                  </div>

                  {cart.items.length > 0 && (
                    <Card className="mt-6 p-4 shadow-md w-full md:w-1/2">
                      <h3 className="text-xl font-bold mb-3">Cart Summary</h3>
                      <ul className="divide-y divide-gray-200 mb-4">
                        {cart.items.map((item) => (
                          <li key={item.product.id} className="py-2 flex justify-between items-center">
                            <div className="flex items-center space-x-4">
                              <span>{item.product.name}</span>
                              <div className="flex items-center space-x-1">
                                <button
                                  onClick={() =>
                                    handleQuantityChange(item.product.id, -1, item.quantity)
                                  }
                                  className="p-1 border rounded hover:bg-gray-100"
                                >
                                  <Minus size={14} />
                                </button>
                                <span className="px-2">{item.quantity}</span>
                                <button
                                  onClick={() =>
                                    handleQuantityChange(item.product.id, 1, item.quantity)
                                  }
                                  className="p-1 border rounded hover:bg-gray-100"
                                >
                                  <Plus size={14} />
                                </button>
                              </div>
                            </div>
                            <div className="flex items-center space-x-4">
                              <span>
                                ₹
                                {(item.product.price * item.quantity).toLocaleString("en-IN", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}
                              </span>
                              <button
                                onClick={() => removeFromCart(item.product.id)}
                                className="text-red-500 hover:text-red-700"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                      <div className="flex justify-between font-semibold border-t pt-2">
                        <span>Total</span>
                        <span>
                          ₹
                          {cart.items
                            .reduce((sum, item) => sum + item.product.price * item.quantity, 0)
                            .toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                      <Button
                        onClick={() => setIsOrderConfirmOpen(true)}
                        className="w-full mt-4 bg-blue-600 hover:bg-blue-700"
                      >
                        Place Order
                      </Button>
                    </Card>
                  )}
                </TabsContent>
              </Tabs>

              {/* Order Confirmation Dialog */}
              <Dialog open={isOrderConfirmOpen} onOpenChange={setIsOrderConfirmOpen}>
                <DialogContent className="w-[90%] sm:w-[80%] md:w-[70%] lg:w-[50%] max-w-3xl">
                  <DialogHeader>
                    <DialogTitle>Confirm Order</DialogTitle>
                    <DialogDescription>Review your order details before submitting.</DialogDescription>
                  </DialogHeader>

                  <div className="space-y-4 py-2">
                    <div className="space-y-2">
                      <h3 className="font-medium">Order Items</h3>
                      <div className="text-sm space-y-1">
                        {cart.items.map((item) => (
                          <div key={item.product.id} className="flex justify-between">
                            <span>{item.product.name} x {item.quantity}</span>
                            <span>₹{(item.product.price * item.quantity).toFixed(2)}</span>
                          </div>
                        ))}
                      </div>
                      <Separator className="my-2" />
                      <div className="flex justify-between font-semibold">
                        <span>Total:</span>
                        <span>
                          ₹{cart.items.reduce((sum, item) => sum + item.product.price * item.quantity, 0).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label htmlFor="notes" className="text-sm font-medium">Order Notes (Optional)</label>
                      <Textarea
                        id="notes"
                        placeholder="Add any special instructions or notes here..."
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="h-24"
                      />
                    </div>
                  </div>

                  <DialogFooter>
                    <Button variant="outline" onClick={() => setIsOrderConfirmOpen(false)}>
                      Cancel
                    </Button>
                    <Button
                      onClick={handlePlaceOrder}
                      className="bg-blue-600 hover:bg-blue-700"
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? "Submitting..." : "Submit Order"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>
          </div>
      </div>
          
      </div>
    </div>
  );
};

export default TakeOrder;