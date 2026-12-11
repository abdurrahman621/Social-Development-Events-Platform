
import express from "express";
import { ObjectId } from "mongodb";
import { fromNodeHeaders } from "better-auth/node";

import { auth } from "../config/auth.js";
import connectDB from "../config/db.js";

const router = express.Router();

// Check logged-in user
const verifyUser = async (req, res, next) => {
    try {
        const session = await auth.api.getSession({
            headers: fromNodeHeaders(req.headers),
        });

        if (!session) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized. Please login first.",
            });
        }

        req.userEmail = session.user.email;
        next();
    } catch (error) {
        res.status(401).json({
            success: false,
            message: "Authentication failed",
        });
    }
};

// GET: All upcoming events (Public)
router.get("/", async (req, res) => {
    try {
        const db = await connectDB();

        const events = await db
            .collection("events")
            .find({
                eventDate: { $gt: new Date() },
            })
            .sort({ eventDate: 1 })
            .toArray();

        res.status(200).json({
            success: true,
            events,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch upcoming events",
        });
    }
});

 // GET: Single event details (Public)
router.get("/:id", async (req, res) => {
  try {
    const { id } = req.params;

    if (!ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid event ID",
      });
    }

    const db = await connectDB();

    const event = await db.collection("events").findOne({
      _id: new ObjectId(id),
    });

    if (!event) {
      return res.status(404).json({
        success: false,
        message: "Event not found",
      });
    }

    res.status(200).json({
      success: true,
      event,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: "Failed to fetch event details",
    });
  }
});


// All routes below require login
router.use(verifyUser);


// CREATE: New Event
router.post("/", async (req, res) => {
    try {
        const {
            title,
            description,
            eventType,
            image,
            location,
            eventDate,
        } = req.body;

        // Check required fields
        if (
            !title ||
            !description ||
            !eventType ||
            !image ||
            !location ||
            !eventDate
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields are required",
            });
        }

        // Validate event date
        const date = new Date(eventDate);

        if (Number.isNaN(date.getTime()) || date <= new Date()) {
            return res.status(400).json({
                success: false,
                message: "Event date must be in the future",
            });
        }

        const db = await connectDB();

        const newEvent = {
            title,
            description,
            eventType,
            image,
            location,
            eventDate: date,
            creatorEmail: req.userEmail,
            createdAt: new Date(),
        };

        const result = await db.collection("events").insertOne(newEvent);

        res.status(201).json({
            success: true,
            message: "Event created successfully",
            eventId: result.insertedId,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to create event",
        });
    }
});

// GET: Logged-in user's joined events
router.get("/joined-events", async (req, res) => {
    try {
        const db = await connectDB();

        const joinedEvents = await db
            .collection("eventParticipants")
            .aggregate([
                {
                    $match: {
                        userEmail: req.userEmail,
                    },
                },
                {
                    $lookup: {
                        from: "events",
                        localField: "eventId",
                        foreignField: "_id",
                        as: "event",
                    },
                },
                {
                    $unwind: "$event",
                },
                {
                    $replaceRoot: {
                        newRoot: "$event",
                    },
                },
                {
                    $sort: {
                        eventDate: 1,
                    },
                },
            ])
            .toArray();

        res.status(200).json({
            success: true,
            events: joinedEvents,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch joined events",
        });
    }
});


// GET: Logged-in user's own events
router.get("/my-events", async (req, res) => {
    try {
        const db = await connectDB();

        const events = await db
            .collection("events")
            .find({ creatorEmail: req.userEmail })
            .sort({ eventDate: 1 })
            .toArray();

        res.status(200).json({
            success: true,
            events,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch your events",
        });
    }
});

// UPDATE: Only own event
router.patch("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid event ID",
            });
        }

        const allowedFields = [
            "title",
            "description",
            "eventType",
            "image",
            "location",
            "eventDate",
        ];

        const updateData = {};

        for (const field of allowedFields) {
            if (req.body[field] !== undefined) {
                updateData[field] = req.body[field];
            }
        }

        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields provided",
            });
        }

        if (updateData.eventDate !== undefined) {
            const eventDate = new Date(updateData.eventDate);

            if (
                Number.isNaN(eventDate.getTime()) ||
                eventDate <= new Date()
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Event date must be in the future",
                });
            }

            updateData.eventDate = eventDate;
        }

        const db = await connectDB();

        const result = await db.collection("events").updateOne(
            {
                _id: new ObjectId(id),
                creatorEmail: req.userEmail,
            },
            {
                $set: {
                    ...updateData,
                    updatedAt: new Date(),
                },
            }
        );

        if (result.matchedCount === 0) {
            return res.status(404).json({
                success: false,
                message: "Event not found or you do not own this event",
            });
        }

        const updatedEvent = await db.collection("events").findOne({
            _id: new ObjectId(id),
        });

        res.status(200).json({
            success: true,
            message: "Event updated successfully",
            event: updatedEvent,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to update event",
        });
    }
});

// JOIN: User joins an event
router.post("/:id/join", async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid event ID",
            });
        }

        const db = await connectDB();

        // Check if event exists
        const event = await db.collection("events").findOne({
            _id: new ObjectId(id),
            eventDate: { $gt: new Date() },
        });

        if (!event) {
            return res.status(404).json({
                success: false,
                message: "Upcoming event not found",
            });
        }

        const participants = db.collection("eventParticipants");

        // Check if user already joined
        const alreadyJoined = await participants.findOne({
            eventId: new ObjectId(id),
            userEmail: req.userEmail,
        });

        if (alreadyJoined) {
            return res.status(409).json({
                success: false,
                message: "You have already joined this event",
            });
        }

        // Save participant information
        await participants.insertOne({
            eventId: new ObjectId(id),
            userEmail: req.userEmail,
            joinedAt: new Date(),
        });

        res.status(201).json({
            success: true,
            message: "You joined the event successfully",
        });
    } catch (error) {
  if (error.code === 11000) {
    return res.status(409).json({
      success: false,
      message: "You have already joined this event",
    });
  }

  res.status(500).json({
    success: false,
    message: "Failed to join event",
  });
}
});


// DELETE: Only own event
router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid event ID",
            });
        }

        const db = await connectDB();

        const result = await db.collection("events").deleteOne({
            _id: new ObjectId(id),
            creatorEmail: req.userEmail,
        });
        if (result.deletedCount > 0) {
            await db.collection("eventParticipants").deleteMany({
                eventId: new ObjectId(id),
            });
        }

        if (result.deletedCount === 0) {
            return res.status(404).json({
                success: false,
                message: "Event not found or you do not own this event",
            });
        }

        res.status(200).json({
            success: true,
            message: "Event deleted successfully",
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to delete event",
        });
    }
});

export default router;
