What is Thread in java ?
-------------------------
A thread is light weight process and it is the basic unit of CPU which can run concurrently with another thread within the same context (process).

It is well known for independent execution. The main purpose of multithreading to boost the execution sequence.

A thread can run with another thread concurrently within the same process so our task will be completed as soon as possible.

In java whenever we define main method then JVM internally creates a thread called main thread under main group.

Program that describes that main is a Thread :
-----------------------------------------------
Whenever we define main method then JVM will create main thread internally under main group, the purpose of this main thread to execute the entire main method code.

In java there is a predefined class called Thread available in java.lang package, this class contains a predefined static factory method currentThread() which will provide currently executing Thread Object.

  public native static Thread currentThread()

Thread t = Thread.currentThread(); //static Factory Method

Thread class has provided predefined method getName() to get the name of the Thread.
                 
		 public String getName();


Program to show main is a thread without method chaning :
-----------------------------------------------------------
public class Main 
{
	public static void main(String[] args) 
	{	
      Thread t1 = Thread.currentThread();
	  System.out.println("Current thread Name is :"+t1.getName());
	}

}

Program to show main is a thread with method chaning :
-------------------------------------------------------
package com.ravi.mt;

public class MainThread 
{
	public static void main(String[] args)
	{
		String name = Thread.currentThread().getName();
		System.out.println("Current Thread Name is :"+name);

	}

}

Note : The main pupose of main thread to execute the entire main method.
--------------------------------------------------------------
How to create user-defined thread ?
-----------------------------------
In order to create user-defined thread we can use the following two packages :

 1) By using java.lang package [JDK 1.0]
  2) By using java.util.concurrent sub package [JDK 1.5]

 
Creating Thread by using java.lang package :
--------------------------------------------
In order to create user-defined thread by using java.lang package we can use the following two techniques :

a) By extending java.lang.Thread class
b) By implementing java.lang.Runnable interface (Functional interface)
 
Note : java.lang.Thread class and java.lang.Runnable interface 
       both are available in java.lang package from JDK 1.0V.
 -------------------------------------------------------------
04-01-2025
-----------
Creating a user thread by extends Thread class approach :
----------------------------------------------------------
public synchronized void start() :
-----------------------------------
start() is a predefined non static method of Thread class which internally performs the following two tasks :

1) It will make a request to the O.S to assign a new thread for concurrent execution.

2) It will implicitly call run() method on the current object.
-------------------------------------------------------------------

package com.ravi.mi;

class Test extends Thread
{
	@Override
	public void run()
	{
		
		System.out.println("Child Thread is running!!!"); 
	}
}

public class UserThread 
{
	public static void main(String[] args)
	{
		System.out.println("Main thread started!!!"); 
		
		Test t1 = new Test(); 
		t1.start();
				
		System.out.println("Main thread ended!!!"); 

	}

}

In the above program, we have two threads, main thread which is responsible to execute main method and Thread-0 thread which is responsible to execute run() method. [04-JAN-25]

In entire Multithreading start() is the only method which is responsible to create a new thread.
------------------------------------------------------------------
public final boolean isAlive() :-
-----------------------------
It is a predefined non static method of Thread class through which we can find out whether a thread has started or not ?

As we know a new thread is created/started after calling start() method so if we use isAlive() method before start() method, it will return false but if the same isAlive() method if we invoke after the start() method, it will return true.

We can't restart a thread in java if we try to restart then It will generate an exception i.e java.lang.IllegalThreadStateException


package com.ravi.is_alive;

class Demo extends Thread
{
	@Override
	public void run()
	{
		System.out.println("Child Thread is running in a separate Stack");
	}
}

public class IsAlive {

	public static void main(String[] args) 
	{
		Demo d1 = new Demo();
		System.out.println("Is child thread started before start() :"+d1.isAlive());
		
		d1.start();
		System.out.println("Is child thread started after start():"+d1.isAlive());
		
		d1.start();  //java.lang.IllegalThreadStateException 
	
	}
}
-------------------------------------------------------------------
package com.ravi.basic;

class Stuff extends Thread
{
	@Override
	public void run() 
	{		
		String name = Thread.currentThread().getName();		
		System.out.println("Child Thread is Running, name is :"+name);
	}	
}
public class ExceptionDemo 
{
	public static void main(String[] args)
	{		
		String name = Thread.currentThread().getName();		
	    System.out.println(name+" thread started");		
	
		Stuff s1 = new Stuff(); 
		Stuff s2 = new Stuff(); 		
				
		s1.start();
		s2.start();
		
		System.out.println(10/0);
		
		System.out.println("Main Thread Ended");
	}

}

Note :- Here main thread is interrupted due to AE but still child thread will be executed because child threads are executing with separate Stack
-------------------------------------------------------------------
05-01-2025
-----------
WAP to show that when we work with multiple threads then processor will frequently move from one thread to another thread.

package com.ravi.basic;

class Sample extends Thread
{
	@Override
	public void run()
	{
		String name = Thread.currentThread().getName();
		
		for(int i=1; i<=10; i++)
		{
			System.out.println("i value is :"+i+ " by "+name+ " thread");
		}
		
	}
}

public class ThreadLoop 
{	
	public static void main(String[] args)
	{	
		Sample s1 = new Sample();
		s1.start();
		
	
       String name = Thread.currentThread().getName();
		
		for(int i=1; i<=10; i++)
		{
			System.out.println("i value is :"+i+ " by "+name+ " thread");
		}
		
		int x = 1;
		do
		{
			System.out.println("India by :"+name);
			x++;
		}
		while(x<=10);
		
		
	}
}

In the above program, Processor is frequently moving from main thread to child thread.
------------------------------------------------------------------
How to set and get the name of the Thread : 
--------------------------------------------------
Whenever we create a userdefined Thread in java then by default JVM assigns the name of thread is Thread-0, Thread-1, Thread-2 and so on.

If a user wants to assign some user defined name of the Thread, then Thread class has provided a predefined method called setName(String name) to set the name of the Thread.

On the other hand we want to get the name of the Thread then Thread class has provided a predefined method called getName().

public final void setName(String name)  //setter

public final String getName()  //getter
------------------------------------------------------------------
package com.ravi.basic;
class DoStuff extends Thread  
{
	@Override
	public void run()
	{
		String name = Thread.currentThread().getName();
		System.out.println("Running Thread name is :"+name);
	}
}
public class ThreadName 
{
	public static void main(String[] args) throws InterruptedException 
	{
		DoStuff t1 = new DoStuff(); 
		DoStuff t2 = new DoStuff(); 
			
		
		
		t1.start();			
		t2.start();	
		
			
			
	System.out.println(Thread.currentThread().getName()+" thread is running.....");
	}
}

We are not providing the user-defined names so by default the name of thread would be Thread-0, Thread-1.
------------------------------------------------------------------
package com.ravi.basic;
class Demo extends Thread
{
	@Override
	public void run()
	{
		 String name = Thread.currentThread().getName();
		 System.out.println("Running Thread name is :"+name);
	}
}
public class ThreadName1 
{
	public static void main(String[] args) 
	{
	   Thread t = Thread.currentThread();
	   t.setName("Parent");
	   
	   Demo d1 = new Demo();
	   Demo d2 = new Demo();
	   
	   d1.setName("Child1");
	   d2.setName("Child2");
	   
	   d1.start();
	   d2.start();
	   
	   String name = Thread.currentThread().getName();
	   System.out.println(name + " Thread is running Here..");
	   
	   
	}
}

Note : Here we are providing the user-defined name i.e child1 and child2 for both the user-defined thread.
-------------------------------------------------------------------
package com.ravi.basic;

import java.util.InputMismatchException;
import java.util.Scanner;

class BatchAssignment extends Thread
{
	@Override
	public void run()
	{
		String name = Thread.currentThread().getName();
		
		if(name !=null && name.equalsIgnoreCase("Placement"))
		{
			this.placementBatch();
		}
		else if(name !=null && name.equalsIgnoreCase("Regular"))
		{
			this.regularBatch();
		}
		else
		{
			throw new NullPointerException("Name can't be null");
		}
	}
	
	public void placementBatch()
	{
		System.out.println("I am a placement batch student.");
	}
	
	public void regularBatch()
	{
		System.out.println("I am a Regular batch student.");
	}
}


public class ThreadName2 
{
	public static void main(String[] args) 
	{
		Scanner sc = new Scanner(System.in);	
		try(sc)
		{
			System.out.print("Enter your Batch Title :");
			String title = sc.next();
			
			BatchAssignment b = new BatchAssignment();
			b.setName(title);
			
			b.start();
		}
		catch(InputMismatchException e)
		{
			System.out.println("Invalid Input");
		}
		
		
	}

}
------------------------------------------------------------------
Thread.sleep(long millisecond) :   
-------------------------------
If we want to put a thread into temporarly waiting state then we should use sleep() method.

The waiting time of the Thread depends upon the time specified by the user in millisecond as parameter to sleep() method.

It is a static method of Thread class.

Thread.sleep(1000); //Thread will wait for 1 second


It is throwing a checked Exception i.e InterruptedException because there may be chance that this sleeping thread may be interrupted by a thread so provide either try-catch or declare the method as throws.
-------------------------------------------------------------------
package com.ravi.basic;

class Sleep extends Thread
{
   @Override
   public void run() 
   {	
	   
	 for(int i=1; i<=10; i++)
	 {
		System.out.println("i value is :"+i);
		try
		{
			 Thread.sleep(1000);
		}
		catch(InterruptedException e)
		{
			System.out.println("Thread is interrupted "+e);
		}
	 }
   }
   
}
public class SleepDemo 
{
	public static void main(String[] args)  
	{
	   Sleep s1 = new Sleep();
	   s1.start();	 
	  	  
	}
}

Note : Here child thread is not interrupted, so catch block will not be executed.
------------------------------------------------------------------
package com.ravi.basic;

class MyTest extends Thread 
{		
		
	@Override
	public void run()  
	{		
		System.out.println("Child Thread id is :"+Thread.currentThread().getId());  
		
		for(int i=1; i<=5; i++) 
		{
			System.out.println("i value is :"+i); //11  22  33   44   55
			try
			{
				Thread.sleep(1000);				
			}
			catch(InterruptedException e)
			{
				System.err.println("Thread has Interrupted");
			}
		}
	}
}
public class SleepDemo1 
{
	public static void main(String[] args) 
	{		
		System.out.println("Main Thread id is :"+Thread.currentThread().getId());  //1
		
		MyTest m1 = new MyTest();		
		MyTest m2 = new MyTest();
		
		m1.start();
		m2.start();			
	}
}
-----------------------------------------------------------------
Assignment :
------------
Thread.sleep(long mills, int nanos);

06-01-2025
----------
IQ :- If we write Thread.sleep(1000) then exactly after 1 sec the Thread will re-start?

Ans :- No, We can't say that the Thread will directly move from waiting state to Running state. 

The Thread will definetly wait for 1 sec in the waiting state and then again it will re-enter into Runnable state which is control by Thread Schedular so we can't say that the Thread will re-start just after 1 sec.
------------------------------------------------------------------
Anonymous inner class by using Thread class :
---------------------------------------------
Case 1:
-------
Creating Anonymous inner class object using Thread class with ref.

package com.ravi.basic;

public class AnonymousThreadWithReference
{
	
	public static void main(String[] args) 
	{
		Thread t1 = new Thread()
		{
			@Override
			public void run()
			{
				String name = Thread.currentThread().getName();
				System.out.println(name+" thread is running Here.");
			}
		};
		t1.start();
		String name = Thread.currentThread().getName();
		System.out.println("Currently Executing Thread name is :"+name);


	}

}
------------------------------------------------------------------
Case 2 :
----------
Creating Anonymous inner class object using Thread class without ref.

package com.ravi.basic;

public class AnonymousThreadWithoutReference {

	public static void main(String[] args) 
	{
		new Thread()
		{
			@Override
			public void run()
			{
				String name = Thread.currentThread().getName();
				System.out.println(name+" thread is running Here.");
			}
		}.start();

	}

}
--------------------------------------------------------------07-01-2025
----------
join() method of Thread class :
-------------------------------
The main purpose of join() method to put the current thread into waiting state until the other thread finish its execution.

Here the currently executing thread stops its execution and the thread goes into the waiting state. The current thread remains in the wait state until the thread on which the join() method is invoked has achieved its dead state.

It also throws checked exception i.e InterruptedException so better to use try catch or declare the method as throws.

It is a non static method so we can call this method with the help of Thread object reference.
-------------------------------------------------------------
package com.ravi.basic;

class Join extends Thread
{
	@Override
	public void run()
	{
		String name = Thread.currentThread().getName();
		for(int i=1; i<=5; i++)
		{
			System.out.println("i value is :"+i+" by "+name);
			try
			{
				Thread.sleep(1000);
			}
			catch(InterruptedException e)
			{
				e.printStackTrace();
			}
		}
		System.out.println(name+ "Thread is dead now");
	}
}

public class JoinDemo 
{
	public static void main(String[] args) throws InterruptedException  
	{
		System.out.println("Main Thread started");
		
		Join j1 = new Join();		
		Join j2 = new Join();
		Join j3 = new Join();
		
		j1.setName("J1");
		j2.setName("J2");
		j3.setName("J3");
		
		
		j1.start();
		j1.join();
		System.out.println("Main Thread wake up");
		j2.start();
		j3.start();
		
		System.out.println("Main Thread Completed");
		
	}

}
--------------------------------------------------------------
package com.ravi.basic;

class Alpha extends Thread   
{
	@Override
	public void run()
	{
		Thread t = Thread.currentThread();
		String name = t.getName();	//Alpha_Thread is current thread		
		
		Beta b1 = new Beta();
		b1.setName("Beta_Thread");
        b1.start();  
        try 
        {
			b1.join(); //Alpha thread is waiting 4 Beta Thread to complete
		
			System.out.println("Alpha thread re-started");
		} 
        catch (InterruptedException e) 
        {			
			e.printStackTrace();
		}
		
		for(int i=1; i<=10; i++)
		{
			System.out.println(i+" by "+name);
		}
		
	}
}

public class JoinDemo2 
{
	public static void main(String[] args) 
	{
		Alpha a1 = new Alpha();
		a1.setName("Alpha_Thread");
		a1.start();
	}
}

class Beta extends Thread
{
	@Override
	public void run()
	{
		Thread t = Thread.currentThread();
		String name = t.getName();	
		
		for(int i=1; i<=20; i++)
		{
			System.out.println(i+" by "+name);
			try
			{
				Thread.sleep(500);
			}
			catch(InterruptedException e) {
				
			}
		}
		System.out.println("Beta Thread Ended");
	}
}
--------------------------------------------------------------
package com.ravi.basic;

public class JoinDemo1 
{
	public static void main(String[] args) throws InterruptedException 
	{
       System.out.println("Main Thread started");
       
       Thread t = Thread.currentThread();
       
       for(int i=1; i<=10; i++)
       {
    	   System.out.println(i+" by "+t.getName());
       }
       
       t.join();  //Deadlock [Main thread is waiting 4 main thread to complete]
           
       System.out.println("Main Thread Ended");
	}
}

Note : Here main thread is waiting for main thread to 
       complete so, It is deadlock situation.
--------------------------------------------------------------
Assignment :

join(long millis)
join(long millis, long nanos)
--------------------------------------------------------------
Assigning target by Runnable interface :[Loose Coupling]
----------------------------------------------------------
By using Runnable interface we can assign different targets to our thread but thread will be created by using start() method 
of Thread class.

package com.ravi.basic;

class Demo1 implements Runnable
{
	@Override
	public void run() 
	{
		System.out.println("Thread is Running");		
	}	
}

public class RunnableDemo
{
   public static void main(String [] args)
   {
	   System.out.println("Main");
	  Demo1 d = new Demo1();
	  Thread t1 = new Thread(d);
	  t1.start();
   }
}   
--------------------------------------------------------------
Assigning different Target by multiple thread :
------------------------------------------------
package com.ravi.basic;

class Tatkal implements Runnable
{
	@Override
	public void run()
	{
		String name = Thread.currentThread().getName();
		System.out.println(name+" is booking ticket under Tatkal Scheme");
	}	
}
class PremimumTatkal implements Runnable
{
	@Override
	public void run()
	{
		String name = Thread.currentThread().getName();
		System.out.println(name+" is booking ticket under PremimumTatkal Scheme");		
	}	
}

public class RunnableDemo1 
{
	public static void main(String[] args) throws InterruptedException 
	{			
		Thread t2 = new Thread(new PremimumTatkal(),"Smith");
		t2.start();
			
		Thread t1 = new Thread(new Tatkal(),"Scott");
		t1.start();		
		
		Thread t3 = new Thread(new Tatkal(), "Martin");
		t3.start();
		
		
	}

}
--------------------------------------------------------------
08-01-2025
----------
Thread class Constructor :
--------------------------
We have total 10 constructors in the Thread class, The following are commonly used constructor in the Thread class

1) Thread t1 = new Thread();

2) Thread t2 = new Thread(String name);

3) Thread t3 = new Thread(Runnable target);

4) Thread t4 = new Thread(Runnable target, String name);

5) Thread t5 = new Thread(ThredGroup tg, String name);

6) Thread t6 = new Thread(ThredGroup tg, Runnable target);

7) Thread t7 = new Thread(ThredGroup tg, Runnable target, String name);
--------------------------------------------------------------
Anonymous inner class by using Runnable interface :
--------------------------------------------------
Case 1 :
---------
Implementing run() method by using Anonymous inner class :
-----------------------------------------------------------
package com.ravi.mi;

public class AnonymousRunnable {

	public static void main(String[] args) 
	{
		Runnable r1 = new Runnable() 
		{			
			@Override
			public void run() 
			{
				String name = Thread.currentThread().getName();
				System.out.println(name);				
			}
		};
		Thread t1 = new Thread(r1);
		t1.start();	

	}

}
--------------------------------------------------------------
Case 2 :
--------
By using Lambda :
-----------------
package com.ravi.runnable_ex;

public class RunnableLambdaDemo {

	public static void main(String[] args) 
	{
		Runnable r1 = ()->
		{
			String name = Thread.currentThread().getName();
			System.out.println("Current Thread Name is :"+name);
					
		};
		
		Thread t1 = new Thread(r1,"Child1");
		t1.start();

	}

}
--------------------------------------------------------------
Case 3 :
--------
package com.ravi.runnable_ex;

public class RunnableImplementationUsingConstructor {

	public static void main(String[] args) 
	{
		Thread t1 = new Thread(new Runnable()
		{
			@Override
			public void run() 
			{
				String name = Thread.currentThread().getName();
				System.out.println("Current Thread Name is :"+name);								
			}
				
		});
		t1.start();

	}

}
-------------------------------------------------------------
Case 4 :
---------
package com.ravi.runnable_ex;

public class RunnableImplementationUsingConstructorWithoutRef {

	public static void main(String[] args) 
	{
		new Thread(new Runnable()
		{
					@Override
					public void run() 
					{
						String name = Thread.currentThread().getName();
						System.out.println("Current Thread Name is :"+name);						
					}
			
				}).start();
	}
}
-------------------------------------------------------------
Case 5 :
----------
package com.ravi.runnable_ex;

public class LambdaImplementationInConstructor {

	public static void main(String[] args) 
	{
		new Thread(()-> System.out.println(Thread.currentThread().getName())).start();
		
		new Thread(()-> System.out.println(Thread.currentThread().getName()),"Child1").start();
	}

}
--------------------------------------------------------------
Limitation of Multithreading :
-------------------------------
Multithreading is very good to complete our task as soon as possible but in some situation, It provides some wrong data or wrong result.

In Data Race or Race condition, all the threads try to access the resource at the same time so the result may be corrupted.

In multithreading if we want to perform read operation and data is not updatable then multithreading is good but if the data is updatable data (modifiable data) then multithreading may produce some wrong result or wrong data as shown in the diagram. [08-JAN-25]
-------------------------------------------------------------
package com.ravi.runnable_ex;

class Customer implements Runnable
{
	private int availableSeat = 1;
	private int wantedSeat;
	
	public Customer(int wantedSeat) 
	{
		super();
		this.wantedSeat = wantedSeat;
	}
	
	@Override
	public  void run() 
	{
	  String name = null;
	  
	  if(availableSeat >= wantedSeat)
	  {
		  name = Thread.currentThread().getName();
		  System.out.println(wantedSeat+ " berth is reserved for :"+name);
		  availableSeat = availableSeat - wantedSeat;		  
	  }
	  else
	  {
		  System.out.println("Available Seat is :"+availableSeat);
		  name = Thread.currentThread().getName();
		  System.err.println("Sorry!!"+name+ " berth is not available");
	  } 
		
	}	
}

public class RailwayReservation {

	public static void main(String[] args) 
	{
		Customer c1 = new Customer(1);

		Thread t1 = new Thread(c1,"Scott");
		Thread t2 = new Thread(c1,"Smith");
		
		t1.start();
		
				
		t2.start();		
	}
}

Most of the time, both the Threads will get the ticket.
--------------------------------------------------------------
package com.ravi.runnable_ex;

class Customer
{
	private double availableBalance = 20000;
	private double withdrawAmount;
	
	public Customer(double withdrawAmount) 
	{
		super();
		this.withdrawAmount = withdrawAmount;
	}
	
	public void withdraw()
	{
		String name = null;
		
		if(withdrawAmount <= availableBalance)
		{			
			name = Thread.currentThread().getName();
			System.out.println(name+" has successfully withdraw :"+withdrawAmount+" amount");
			availableBalance = availableBalance - withdrawAmount;
			
		}
		else
		{
			name = Thread.currentThread().getName();
			System.err.println("Sorry!!!"+name+" you have insufficient balance ");
		}
	}	
	
}

public class BankApplication {

	public static void main(String[] args) throws InterruptedException 
	{
		Customer c1 = new Customer(20000);
		
		Runnable r1 = () -> c1.withdraw();
		
		
		Thread t1 = new Thread(r1,"Scott");
		Thread t2 = new Thread(r1,"Smith");
		
		t1.start();  
		t2.start();		

	}

}
-------------------------------------------------------------
09-01-2025
-----------
***Synchronization :
-------------------
In order to solve the problem of multithreading java software people has introduced synchronization concept.

In order to acheive sycnhronization in java we have a keyword called "synchronized".

It is a technique through which we can control multiple threads but accepting only one thread at a time for Single object.

Synchronization can be divided into two categories :-

1) Method level synchronization

2) Block level synchronization

1) Method level synchronization :-
-----------------------------------
In method level synchronization, the entire method gets synchronized so all the thread will wait at method level and only one thread will enter inside the synchronized area as shown in the diagram. [09-JAN]


2) Block level synchronization
-------------------------------
In block level synchronization the entire method does not get synchronized, only the part of the method gets synchronized so all the thread will enter inside the method but only one thread will enter inside the synchronized block as shown in the diagram (09-JAN-25) 

Note :- In between method level synchronization and block level synchronization, block level synchronization is more preferable because all the threads can enter inside the method so only the PART OF THE METHOD GETS synchronized.

Note :  Synchronized area is a restricated area, with 
permission only, a thread can enter inside synchronized area.
--------------------------------------------------------------
How synchronization logic controls multiple threads ?
------------------------------------------------------
Every Object has a lock(monitor) in java environment and this lock can be given to only one Thread at a time.

Actually this lock is available with each individual object provided by Object class. 

The thread who acquires the lock from the object will enter inside the synchronized area, it will complete its task without any disturbance because at a time there will be only one thread inside the synchronized area(for single Object). *This is known as Thread-safety in java.

The thread which is inside the synchronized area, after completion of its task while going back will release the lock so the other threads (which are waiting outside for the lock) will get a chance to enter inside the synchronized area by again taking the lock from the object and submitting it to the synchronization mechanism.
This is how synchronization mechanism controls multiple Threads.

Note :- Synchronization logic can be done by senior programmers in the real time industry because due to poor synchronization there may be chance of getting deadlock.

--------------------------------------------------------------
//Program on Method Level Synchronization :
-------------------------------------------
package com.ravi.mt;

class Table
{
   public synchronized void printTable(int num) 
   {
     for(int i=1; i<=10; i++)
     {
    	try
    	{
    		Thread.sleep(1000);
    	}
    	catch(InterruptedException e)
    	{
    		e.printStackTrace();
    	}
       System.out.println(num+" X "+i+" = "+(num*i));   
     }
     String name = Thread.currentThread().getName();
     System.out.println(name+" thread is completed!!");
   }
}

public class MethodLevelSynchronization 
{
	public static void main(String[] args) 
	{
		Table obj = new Table(); //lock is created
		
		Thread t1 = new Thread()
		{
			@Override
			public void run()
			{
				obj.printTable(5);
			}
		};
		
		Thread t2 = new Thread()
		{
			@Override
			public void run()
			{
				obj.printTable(10);
			}
		};

		t1.start();  t2.start();
		
	}

}
--------------------------------------------------------------
//Program on Block Level Synchronization :
-------------------------------------------
package com.ravi.mt;

class ThreadName
{
	public void printThreadName()
	{
		String name = Thread.currentThread().getName();
		System.out.println("Running Thread name is :"+name);
		
		synchronized(this)
		{
			System.out.println("Synchronized block started by thread :"+name);
			for(int i = 1; i<=10; i++)
			{
				System.out.println("i value is :"+i+" by "+name);
			}
			System.out.println("Synchronized block ended by thread :"+name);
		}
	}
	
	
}


public class BlockLevelSynchronization {

	public static void main(String[] args) 
	{
		ThreadName tn = new ThreadName();
		
		Runnable r1 = ()-> tn.printThreadName();
		
		Thread t1 = new Thread(r1,"Child1");
		Thread t2 = new Thread(r1,"Child2");
		
		t1.start();  t2.start();

	}

}
------------------------------------------------------------
10-01-2025
----------
Limitation/Drawback of Object Level Synchronization :
------------------------------------------------------
From the given diagram it is clear that there is no interference between t1 and t2 thread because they are passing throgh Object1 where as on the other hand there is no interferenec even in between t3 and t4 threads because they are also passing through Object2 (another object).

But there may be chance that with t1 Thread (object1), t3 or t4 thread can enter inside the synchronized area at the same time, simillarly it is also possible that with t2 thread, t3 or t4 thread can enter inside the synchronized area so the conclusion is, synchronization mechanism does not work with multiple Objects. [09-JAN-25]
------------------------------------------------------------
package com.ravi.advanced;

class PrintTable
{
	    public synchronized void printTable(int n)
	    {
	       for(int i=1; i<=10; i++)
	       {
	    	   System.out.println(n+" X "+i+" = "+(n*i));
	    	   try
	    	   {
	    		   Thread.sleep(500);
	    	   }
	    	   catch(Exception e)
	    	   {	    		   
	    	   }
	       }
	       System.out.println(".......................");
	    }	
}

public class ProblemWithObjectLevelSynchronization
{
	public static void main(String[] args) 
	{
		
		PrintTable pt1 = new PrintTable(); //lock1 [2 , 3]		
		PrintTable pt2 = new PrintTable(); //lock2 [8 , 9]	
				
		Thread t1 = new Thread()  //Anonymous inner class concept
				{
			       @Override
			       public void run()
			       {
			    	   pt1.printTable(2);	//lock1
			       }			   
				};
		       	        
		        Thread t2 = new Thread()
				{
			       @Override
			       public void run()
			       {
			    	   pt1.printTable(3);	//lock1
			       }			   
				};
		                
		        Thread t3 = new Thread()
				{
			       @Override
			       public void run()
			       {
			    	   pt2.printTable(8);	//lock2
			       }			   
				};
		               
		        Thread t4 = new Thread()
				{
			       @Override
			       public void run()
			       {
			    	   pt2.printTable(9); //lock2
			       }			   
				};
				 t1.start();	t2.start();	 t3.start();  t4.start(); 
	}
}

Here we are getting exprected output because two locks are available from two differenet object. It is clear that synchronization logic will not work with multiple objects.

To avoid this problem, We introduced static synchronization.
------------------------------------------------------------
**Static Synchronization :
------------------------
If we make our synchronized method as a static method then it is called static synchronization.

Here, To call static synchronized method, object is not required.

The thread will take the lock from class but not object because we can call the static method with the help of class name.

Unlike Object, we cann't create multiple classes in the same package.

For synchronized block we can write the following code :

synchronized(ClassName.class)
{

}
------------------------------------------------------------
package com.ravi.advanced;
class MyTable     
{
	 public static synchronized void printTable(int n)  //static synchronization
	    {
	       for(int i=1; i<=10; i++)
	       {
	    	   try
	    	   {
	    		   Thread.sleep(100);
	    	   }
	    	   catch(InterruptedException e)
	    	   {
	    		  System.err.println("Thread is Interrupted...");
	    	   }
	    	   System.out.println(n+" X "+i+" = "+(n*i));
	       }
	       System.out.println("------------------------");
	    }
}
public class StaticSynchronization 
{
	public static void main(String[] args)
	{
			        Thread t1 = new Thread()
					{
				      @Override
				      public void run()
				      {
				    	 MyTable.printTable(5); 
				      }
					};		
					
					Thread t2 = new Thread()
					{
				      @Override
				      public void run()
				      {
				    	  MyTable.printTable(10);
				      }
					};										

					Runnable r3 = ()-> MyTable.printTable(15);
					Thread t3 = new Thread(r3);
					
					t1.start();
					t2.start();	
					t3.start();
					
		}
}
------------------------------------------------------------
Thread Priority :
-----------------
Thread Priority :
-----------------
It is possible in java to assign priority to a Thread. Thread class has provided two predefined methods setPriority(int newPriority) and getPriority() to set and get the priority of the thread respectively.

In java we can set the priority of the Thread in numbers from 1- 10 only where 1 is the minimum priority and 10 is the maximum priority.

Whenever we create a thread in java by default its priority would be 5 that is normal priority.

The user-defined thread created as a part of main thread will acquire the same priority of main Thread.

Thread class has also provided 3 final static variables which are as follows :-

public static final int MIN_PRIORITY = 1;
public static final int NORM_PRIORITY = 5;
public static final int MAX_PRIORITY = 10;


Note :- We can't set the priority of the Thread beyond the limit(1-10) so if we set the priority beyond the limit (1 to 10) then it will generate an exception java.lang.IllegalArgumentException.
-----------------------------------------------------------
package com.ravi.priority;

public class PriorityDemo1 {

	public static void main(String[] args) 
	{
		Thread t1 = new Thread();
		System.out.println("Priority is :"+t1.getPriority());

	}

}

package com.ravi.priority;

class UserThread extends Thread
{
	
}

public class PriorityDemo2 {

	public static void main(String[] args) 
	{
		int priority = Thread.currentThread().getPriority();
        System.out.println("Main Thread priority is :"+priority);
        
        UserThread ut = new UserThread();
        System.out.println("User Thread priority is :"+ut.getPriority());
              
        
	}

}

ote : By default every thread even main thread is having default priority i.e 5.
-----------------------------------------------------------
package com.ravi.priority;

class Foo extends Thread
{
	
}

public class PriorityDemo3 
{
	public static void main(String[] args) 
	{
       Thread t = Thread.currentThread();
       t.setPriority(Thread.MAX_PRIORITY);
       
       
       Foo f1 = new Foo();
       System.out.println("Child Thread priority is :"+f1.getPriority());
       
       //f1.setPriority(11); //Invalid [java.lang.IllegalArgumentException]
       
       
       
       

	}

}

Note : Always child thread will acquire main thread priority.

package com.ravi.priority;

class Priority extends Thread
{
	@Override
	public void run()
	{
		int count = 0;
		for(int i = 1; i<=1000000; i++)
		{
			count++;
		}
		
		int priority = Thread.currentThread().getPriority();
		String name = Thread.currentThread().getName();
		
		System.out.println("The priority is :"+priority+" and thread name is :"+name);
		
	}
}

public class PriorityDemo4 
{
	public static void main(String[] args)
	{
		Priority p1 = new Priority();
		Priority p2 = new Priority();
		
		p1.setPriority(Thread.MIN_PRIORITY);
		p2.setPriority(Thread.MAX_PRIORITY);
		
		p1.setName("Last");
		p2.setName("First");
		
		p1.start();  p2.start();
		
	}

}
Most of time the thread having highest priority will complete its task but we can't say that it will always complete its task first that means Thread schedular dominates over the priority of the Thread.
------------------------------------------------------------
Lab Task :
----------
Problem Statement:
You are tasked with creating an education institute course enrollment system using Java. The system should provide courses and offers to students, allowing them to view available courses, ongoing offers, and enroll in their preferred courses.



Classes:
class Course:



Attributes:

-> id (int): Unique identifier for the course.

-> name (String): Name of the course.

-> fee (double): Fee for the course.



Methods:

-> Course(int id, String name, double fee): Constructor to initialize the course attributes.

-> getId(): Returns the course ID.

-> getName(): Returns the course name.

-> getFee(): Returns the course fee.



class Offer:



Attributes:

-> offerText (String): Description of the special offer provided by the education institute.



Methods:

-> Offer(String offerText): Constructor to initialize the offer description.

-> getOfferText(): Returns the offer description.



class EducationInstitute:



Attributes:

-> courses (Course[]): An array to store the available courses.

-> offers (Offer[]): An array to store ongoing offers.



Methods:

-> EducationInstitute(): Constructor to initialize courses and offers.

-> getCourses(): Returns the array of available courses.

-> getOffers(): Returns the array of ongoing offers.

-> enrollStudentInCourse(int courseId, String studentName): Simulates the enrollment process and prints a message when a student -> enrolls in a course.



class Student:

Attributes:

-> name (String): Name of the student.

-> institute (EducationInstitute): Reference to the education institute where the student interacts.



Methods:

-> Student(String name, EducationInstitute institute): Constructor to initialize the student with their name and the education institute reference.

-> viewCoursesAndFees(): Displays the available courses and their fees.

-> viewOffers(): Displays the ongoing offers.

-> enrollInCourse(int courseId): Enrolls the student in the specified course using the education institute's enrollment process.



class Main :



The EducationInstituteApp class is the main program that simulates concurrent student interactions using threads. It creates an education institute, initializes students, and allows them to view course details, ongoing offers, and enroll in courses concurrently without disturbing the execution flow of each thread.



Instructions for Students:

-> Implement the above classes and their methods following the given specifications.

-> Create an instance of EducationInstitute, and initialize courses and offers with hardcoded data for simplicity.

-> Create two students: "John" and "Alice". Allow them to view available courses, check ongoing offers, and enroll in their preferred courses concurrently using threads.

-> Use the Thread class to simulate concurrent student interactions. Ensure that the system provides a responsive user experience for multiple students.

-> Test your program with multiple executions and verify that students can view course details, offers, and enroll without conflicts.

-> Feel free to enhance the program with additional features or error handling to further improve its functionality.



[Note : Include appropriate comments and use meaningful variable names to make your code more readable and understandable.]



Sample Output :



Available Courses:

1. Mathematics - Fee: Rs.1000.0

2. Science - Fee: Rs.1200.0

3. English - Fee: Rs.900.0

Ongoing Offers:

Special discount: Get 20% off on all courses!

Limited time offer: Enroll in any two courses and get one course free!

Virat has enrolled in the course: Mathematics



Available Courses:

1. Mathematics - Fee: Rs.1000.0

2. Science - Fee: Rs.1200.0

3. English - Fee: Rs.900.0

Ongoing Offers:

Special discount: Get 20% off on all courses!

Limited time offer: Enroll in any two courses and get one course free!

Dhoni has enrolled in the course: Science
-------------------------------------------------------------
package com.ravi.educational_institute;

public class Course {
	private int courseId;
	private String courseName;
	private double courseFee;

	public Course(int courseId, String courseName, double courseFee) {
		super();
		this.courseId = courseId;
		this.courseName = courseName;
		this.courseFee = courseFee;
	}

	public int getCourseId() {
		return courseId;
	}

	public String getCourseName() {
		return courseName;
	}

	public double getCourseFee() {
		return courseFee;
	}

	@Override
	public String toString() {
		return "Course [courseId=" + courseId + ", courseName=" + courseName + ", courseFee=" + courseFee + "]";
	}

}


package com.ravi.educational_institute;

public class Offer 
{
  private String offerText;

	public Offer(String offerText) {
		super();
		this.offerText = offerText;
	}

	public String getOfferText() {
		return offerText;
	}
  
	
  
}


package com.ravi.educational_institute;

public class EducationInstitute 
{
  private Course  courses[];
  private Offer offers[];
  private int count;
  
	public EducationInstitute(Course[] courses, Offer[] offers) {
		super();
		this.courses = courses;
		this.offers = offers;
	}
		
	
	
	public Course[] getCourses() {   
		return courses;
	}




	public Offer[] getOffers() {
		return offers;
	}




	public int getCount() {
		return count;
	}


	public void enrollStudentInCourse(int courseId, String studentName)
	{
		for(int i=0; i<courses.length; i++)
		{
			if(courseId == courses[i].getCourseId())
			{
				System.out.println(studentName +" enrolled in : "+courses[i].getCourseName());
			}
		}
	}
  
}

  package com.ravi.educational_institute;

public class Student 
{ 
  private String name;
  private EducationInstitute educationInstitute;
  
  
  public Student(String name, EducationInstitute educationInstitute) {
	super();
	this.name = name;
	this.educationInstitute = educationInstitute;
}

  public void viewCoursesAndFees()
  {
	 Course[] courses = educationInstitute.getCourses(); 
	 
	 for(Course course : courses)
	 {
		 System.out.println(course.getCourseId()+" : "+course.getCourseName()+" : "+course.getCourseFee());
	 }
  }
  
  public void viewOffers()
  {
	  Offer[] offers = educationInstitute.getOffers();
	  for(Offer offer : offers)
	  {
		  System.out.println(offer.getOfferText());
	  }
  }
  
  public void enrollInCourse(int courseId)
  {
	  educationInstitute.enrollStudentInCourse(courseId, name);
  }
}

package com.ravi.educational_institute;

public class Main {

	public static void main(String[] args) throws InterruptedException 
	{
		Course [] course = {new Course(1, "Java", 29000),new Course(2, ".Net", 25000), new Course(3, "Python", 27000)};
		Offer [] offer = {new Offer("Special discount: Get 20% off on all courses!"), new Offer("Limited time offer: Enroll in any two courses and get one course free!")};
		EducationInstitute ei = new EducationInstitute(course, offer);
		
		Student john = new Student("John",ei);
		Student alice = new Student("Alice",ei);
		
		Thread t1 = new Thread()
				{
			      @Override
			      public void run()
			      {
			    	  System.out.println("Available Courses and Fees :");
				    	 john.viewCoursesAndFees();
				    	 System.out.println("Available Offers :");
				    	 john.viewOffers();
				    	 john.enrollInCourse(1);
				    	 
			    	 
			      }
				};
				
		
		
		
		Thread t2 = new Thread()
		{
	      @Override
	      public void run()
	      {
	    	 System.out.println("Available Courses and Fees :");
		     alice.viewCoursesAndFees();
		     System.out.println("Available Offers :");
		     alice.viewOffers();
	    	 alice.enrollInCourse(3);
	    	 
	    	 
	      }
		};
		t1.start();
		t1.join();
		System.out.println(".....................");
		System.out.println();
        t2.start();	
	}
}
-------------------------------------------------------------
Thread.yield() :[Prevent from over-utilisation a CPU]
-------------------------------------------------------
It is a static method of Thread class.

It will send a notification to thread schedular to stop the currently executing Thread (In Running state) and provide a chance to Threads which are in Runnable state to enter inside the running state having same priority or higher priority than currently executing Thread. 

Here The running Thread will directly move from Running state to Runnable state.

The Thread schedular may accept OR ignore this notification message given by currently executing Thread.

Here there is no guarantee that  after using yield() method the running Thread will move to Runnable state and from Runnable state the thread can move to Running state.[That is the reason yield() method is not throwing InterruptedExecption]

If the thread which is in runnable state is having low priority than the current executing thread in Running state,  then currently executing thread will continue its execution.

*It is mainly used to avoid the over-utilisation a CPU by the current Thread.
-------------------------------------------------------------
package com.nit.testing;

class Test implements Runnable
{
	@Override
	public void run()
	{
		String name = Thread.currentThread().getName();
		
		for(int i=1; i<=10; i++)  
		{
			System.out.println(i+" by "+name+ " thread");
			
			if(name.equals("Child1"))
			{
				Thread.yield();  //give a chance to child2
			}
			
		}	
	}
}

public class YieldDemo {

	public static void main(String[] args) 
	{
		Test t1 = new Test();
		
		Thread child1 = new Thread(t1, "Child1");
		Thread child2 = new Thread(t1, "Child2");
		
		child1.start();  child2.start();

	}

}

Note : In the above program, Generally when child1 thread is
       in running state then it will give a chance to child2
       so most of the time child1 will execute for single cycle inside the loop.
------------------------------------------------------------
20-01-2025
-----------
** Inter Thread Communication(ITC) :
------------------------------------
It is a mechanism to communicate or co-ordinate between two synchronized threads within the context to achieve a particular task.

In ITC we put a thread into wait mode by using wait() method and other thread will complete its corresponding task, after completion of the task it will call notify() method so the waiting thread will get a notification to complete its remaining task.

ITC can be implemented by the following method of Object class.

1) public  final void wait() throws InterruptedException

2) public native final void notify()

3) public native final void notifyAll()


public  final void wait() throws InterruptedException :-
-------------------------------------------------------------
It is a predefined non static method of Object class. We can use this method from synchronized area only otherwise we will get java.lang.IllegalMonitorStateException.

It will put a thread into temporarly waiting state and it will release the Object lock, It will remain in the wait state till another thread provides a notification message on the same object, After getting the lock (not notification message), It will wake up and it will complete its remaining task.

public native final void notify() :-
-------------------------------------
It will wake up the single thread that is waiting on the same object.It will not release the lock , once synchronized area is completed then only lock will be released.

Once a waiting thread(wait()) will get the notification from the another thraed using notify()/notifyAll() method then the waiting thread will move from Blocked state to Runnable state(Ready to run state) but it will continue its execution after getting the lock.

public native final void notifyAll() :-
----------------------------------------
It will wake up all the threads which are waiting on the same object.It will not release the lock , once synchronized area is completed then only lock will be released.

*Note :- wait(), notify() and notifyAll() methods are defined in Object class but not in Thread class because these methods are related to lock(because we can use these methods from the synchronized area ONLY) and Object has a lock so, all these methods are defined inside Object class.


*** Difference between sleep() and wait() [20-JAN-25]

The following program explains we should use these methods from synchronized area only otherwise we will get java.lang.IllegalMonitorStateException.

package com.ravi.itc;


public class ITCDemo1 
{
	public  static void main(String[] args) throws InterruptedException 
	{
	    Object obj = new Object();
	    obj.wait();
	
	}
	
	

}
--------------------------------------------------------------
package com.ravi.itc;

class Test extends Thread
{
	private int val = 0;  // 1  3  6  10  15  21
	
	@Override
	public void run()
	{
		for(int i=1; i<=100; i++)
		{
			val = val + i;   
		}
		
		
	}
	
	public int getVal()
	{
		return this.val;
	}
	
	
	
}

public class ITCDemo2 
{
	public static void main(String[] args) throws InterruptedException 
	{
       System.out.println("Main Thread Started...");
       
       Test t1 = new Test();
       t1.start();
       
      Thread.sleep(1);
       
       System.out.println(t1.getVal());
       
       System.out.println("Main Thread ended!!!");
      
	}

}


Note : In the above program, there is no co-ordination between 
main thread and child thread so the value of val will change based on loop iteration so output is un-predictable
---------------------------------------------------------------

package com.ravi.itc;

class Demo extends Thread
{
	private int val = 0;
	
	@Override
	public void run()
	{
		//child thread will wait for Object lock
		synchronized(this)
		{
			System.out.println("Loop Started");
			for(int i=1; i<=10; i++)
			{				
				val = val + i;
			}
			System.out.println("Sending notification to main thread");
			notify();
			
		}
	}
	
	public int getVal()
	{
		return this.val;
	}
	
	
	
	
	
}

public class ITCDemo3 {

	public static void main(String[] args) throws InterruptedException 
	{		
		Demo d1 = new Demo();
		d1.start();
		
				
		synchronized(d1)
		{
			//Suspended
			System.out.println("Waiting for child thread to complete");
			System.out.println("Lock is released");
			d1.wait();
			System.out.println("Main Thread wake up");
			System.out.println(d1.getVal());
		}
		
		
	}

}


Note : Here we have co-ordination between main thread and child thread so we will get predicatable output.
-------------------------------------------------------------
21-01-2025
-----------
//Program on ITC where son can withdraw the amount and father
  can deposit the amount.

package com.ravi.itc;

class Customer
{
	private double balance = 10000;
	
	public synchronized void withdraw(double amount) 
	{
		System.out.println("Son is going to withdraw...");
		
		if(amount > balance)
		{
			System.out.println("Less amount, Waiting for deposit..");
			try
			{
				wait();  //lock is released
				System.out.println("Got Notification, Going for withdraw");
			}
			catch(InterruptedException e)
			{
				e.printStackTrace();
			}
		}
		this.balance = this.balance - amount;
		System.out.println("Amount after withdraw is :"+this.balance);
		
	}
	
	
	public synchronized void deposit(double amount)
	{
	   System.out.println("Going to deposit the amount...");
	   this.balance = this.balance + amount;
	   System.out.println("Deposit Completed, Balance after deposit is :"+this.balance);
	   notify();
	}
	
}

public class ITCDemo4 
{
	public static void main(String[] args)
	{
		Customer cust = new Customer();
		
		Thread son = new Thread()
		{
		   @Override
		   public void run()
		   {
			   cust.withdraw(15000);
		   }
		};
		
		son.start();
		
		Thread father = new Thread()
		{
		   @Override
		   public void run()
		   {
			   cust.deposit(10000);
		   }
		};			
		  
		father.start();
	}

}
------------------------------------------------------------
//Program to show how to cancel and book the ticket on the same TicketSystem  object

package com.ravi.itc;

class TicketSystem 
{
    private int availableTickets = 5;   //availableTickets = 5
    
    public synchronized void bookTicket(int numberOfTickets) //numberOfTickets = 4
    {
        while (availableTickets < numberOfTickets) // 5  <  4
        {
           System.out.println("Not enough tickets available, Waiting for cancellation...");
            try 
            {
                wait(); 
            }
            catch (InterruptedException e) 
            {
                e.printStackTrace();
            }
        }
        availableTickets = availableTickets - numberOfTickets;  //5 - 4
        
        System.out.println("Booked " + numberOfTickets + " ticket(s). Remaining tickets: " + availableTickets);
        notify(); 
              
    }

    
  public synchronized void cancelTicket(int numberOfTickets)//numberOfTickets = 2 
    {
        availableTickets = availableTickets + numberOfTickets;
        System.out.println("Canceled " + numberOfTickets + " ticket(s). Available tickets: " + availableTickets);
        notify(); 
    }
}


public class ITCDemo5 
{
    public static void main(String[] args) 
    {
        TicketSystem ticketSystem = new TicketSystem(); //lock is available

        Thread bookingThread = new Thread()
        {
        	@Override
            public void run() 
        	{
                int[] ticketsToBook = {2, 4, 4};  
                
                for (int ticket : ticketsToBook) //ticket = 4
                {
                    ticketSystem.bookTicket(ticket);
                    try 
                    {
                        Thread.sleep(1000); // give some time b/w booking
                    } 
                    catch (InterruptedException e)
                    {
                        e.printStackTrace();
                    }
                }
        	 }        	
        };
        bookingThread.start();
        
        Thread cancellationThread = new Thread()
       	{
        	@Override
            public void run() 
        	{
                int[] ticketsToCancel = {1, 3, 2};
                
                for (int ticket : ticketsToCancel) //ticket = 2
                {
                    ticketSystem.cancelTicket(ticket);
                    try 
                    {
                        Thread.sleep(1500);  // give some time b/w cancellation
                    } 
                    catch (InterruptedException e) 
                    {
                        e.printStackTrace();
                    }
                }
            }
        };
        cancellationThread.start();
        
        
        
        
    }
}

Note : From the above program it is clear that we can use 
       notify() and wait(), both the methods in the a userdefined method together.
-------------------------------------------------------------
//Program on notifyAll() method :
---------------------------------
package com.ravi.itc;

class Resource 
{
    private boolean flag = false;

    public synchronized void waitMethod() //child1  child2  child3
	{
		System.out.println("Wait");  
		
       	while (!flag)
		{
          try 
		  {
             System.out.println(Thread.currentThread().getName() + " is waiting...");
             System.out.println(Thread.currentThread().getName()+" is Waiting for Notification");
             wait(); 
          } 
		  catch (InterruptedException e) 
		  {
                e.printStackTrace();
          }
        }
        System.out.println(Thread.currentThread().getName() + " thread completed!!");
    }

    
    public synchronized void setMethod() 
	{
		System.out.println("notifyAll");
		this.flag = true;
        System.out.println(Thread.currentThread().getName() + " has make flag value as a true");
        notifyAll(); // Notify all waiting threads that the signal is set
    }
}

public class ITCDemo6
{
    public static void main(String[] args) 
		{   	
    	
    	
        Resource r1 = new Resource(); //lock is created

        Thread t1 = new Thread(() -> r1.waitMethod(), "Child1");
		Thread t2 = new Thread(() -> r1.waitMethod(), "Child2");
		Thread t3 = new Thread(() -> r1.waitMethod(), "Child3");

		t1.start();
        t2.start();
        t3.start();
       
		
		Thread setter = new Thread(() -> r1.setMethod(), "Setter_Thread");
      
		   try 
			{
	            Thread.sleep(2000);
	        } 
			catch (InterruptedException e) 
			{
	            e.printStackTrace();
	        }
		
	       setter.start();
    }
}
-------------------------------------------------------------
22-01-2025
-----------
ThreadGroup :
------------
It is a predefined class available in java.lang Package.

By using ThreadGroup class we can put 'n' number of threads into a single group to perform some common/different operation.

By using ThreadGroup class constructor, we can assign the name of group under which all the thread will be executed.

ThreadGroup tg = new ThreadGroup(String groupName);

ThreadGroup class has provided the following methods :

public String getName() : To get the name of the Group

pubic int activeCount() : How many threads are alive and running under that particular group.

Thread class has provided constructor to put the thread into particular group.

Thread t1 = new Thread(ThreadGroup tg, Runnable target, String name);

By using ThreadGroup class, multiple threads will be executed under single group.
------------------------------------------------------------------
package com.ravi.group;

class Foo implements Runnable
{
	@Override
	public void run() 
	{
		String name = Thread.currentThread().getName();
	    for(int i=1; i<=3; i++)
	    {
	    	System.out.println("i value is :"+i+" by "+name+ " thread");
	    	try
	    	{
	    		Thread.sleep(500);
	    	}
	    	catch(InterruptedException e)
	    	{
	    		e.printStackTrace();
	    	}
	    }
		
	}	
}
 
public class ThreadGroupDemo1 
{
  public static void main(String[] args) throws InterruptedException 
  {
	  
	 ThreadGroup tg = new ThreadGroup("Batch 39");
	 
	 Thread t1 = new Thread(tg, new Foo(), "Scott");
	 Thread t2 = new Thread(tg, new Foo(), "Smith");
	 Thread t3 = new Thread(tg, new Foo(), "Alen");
	 Thread t4 = new Thread(tg, new Foo(), "John");
	 Thread t5 = new Thread(tg, new Foo(), "Martin");
	 
	 t1.start();
	 t2.start();
	 t3.start();
	 t4.start();
	 t5.start();
	 
	 //Thread.sleep(5000);
	 
	System.out.println("How many threads are active under Batch 39 group :"+tg.activeCount());
	 
	System.out.println("Name of the the Group is :"+tg.getName());
	 
	 
	 
  }
}
------------------------------------------------------------------
package com.ravi.group;

class TatkalTicket implements Runnable
{
	@Override
	public void run() 
	{
		String name = Thread.currentThread().getName();
		System.out.println("Tatkal ticket booked by :"+name);		
	}	
}

class PremiumTatkal implements Runnable
{
	@Override
	public void run() 
	{
		String name = Thread.currentThread().getName();
		System.out.println("Premium Tatkal ticket booked by :"+name);
		
	}	
}

public class ThreadGroupDemo3 
{
	public static void main(String[] args) 
	{
       ThreadGroup tatkal = new ThreadGroup("Tatkal");
       ThreadGroup premimumTatkal = new ThreadGroup("Premimum_Tatkal");
       
       
       Thread t1 = new Thread(tatkal, new TatkalTicket(), "t1");
       Thread t2 = new Thread(tatkal, new TatkalTicket(), "t2");
       Thread t3 = new Thread(tatkal, new TatkalTicket(), "t3");
       t1.start();  t2.start();  t3.start();
		
       
       Thread t4 = new Thread(premimumTatkal,new PremiumTatkal(), "t4");
       Thread t5 = new Thread(premimumTatkal,new PremiumTatkal(), "t5");
       Thread t6 = new Thread(premimumTatkal,new PremiumTatkal(), "t6");
       t4.start(); t5.start(); t6.start();
       
		
	}

}
------------------------------------------------------------------
package com.ravi.group;

public class ThreadGroupDemo2 {

	public static void main(String[] args) 
	{
		Thread t = Thread.currentThread();
		System.out.println(t.toString());
	}

}

Note : Here we will get the output as Thread[#1,main,5,main]

1     :  Id of the main thread
main  :  Name of the main thread
5     :  default priority of main thread
main  :  Group name, under which main thread is running
=================================================================
Daemon Thread [Service Level Thread]
------------------------------------
Daemon thread is a low- priority thread which is used to provide background maintenance.  

The main purpose of of Daemon thread to provide services to the user thread.              

JVM can't terminate the program till any of the non-daemon (user) thread is active, once all the user thread will be completed then JVM will automatically terminate all Daemon threads, which are running in the background to support user threads.

The example of Daemon thread is Garbage Collection thread, which is running in the background for memory management.

In order to make a thread as a  Daemon thread , we should use setDaemon(true) which is a non static method Thread class.

public class DaemonThreadDemo1 
{
  public static void main(String[] args) 
	{
	    System.out.println("Main Thread Started...");

        Thread daemonThread = new Thread(() -> 
		{
            while (true) 
			{
                System.out.println("Daemon Thread is running...");
                try 
				{
                    Thread.sleep(1000);
                } 
				catch (InterruptedException e) 
				{
                    e.printStackTrace();
                }
            }
        });

        daemonThread.setDaemon(true); 
        daemonThread.start();

        
        Thread userThread = new Thread(() -> 
		{
            for (int i=1; i<=19; i++) 
			{
                System.out.println("User Thread: " + i);
                try 
				{
                    Thread.sleep(2000);
                } 
				catch (InterruptedException e) 
				{
                    e.printStackTrace();
                }
            }
        });

        userThread.start();

        System.out.println("Main Thread Ended...");
    }
}
--------------------------------------------------------------
public void interrupt() Method of Thread class :
--------------------------------------------------
It is a predefined non static method of Thread class. The main purpose of this method to disturb the execution of the Thread, if the thread is in waiting or sleeping state.

Whenever a thread is interupted then it throws InterruptedException so the thread (if it is in sleeping or waiting mode) will get a chance to come out from a particular logic.

Points :-
---------
If we call interrupt method and if the thread is not in sleeping or waiting state then it will behave normally.

If we call interrupt method and if the thread is in sleeping or waiting state then we can stop the thread  gracefully.

*Overall interrupt method is mainly used to interrupt the
thread safely so we can manage the resources easily.

Methods :
---------
1) public void interrupt () :- Used to interrupt the Thread but the thread must be in sleeping or waiting mode.

2) public boolean isInterrupted() :- Used to verify whether thread is interrupted or not.
--------------------------------------------------------------
class Interrupt extends Thread
{
   @Override
   public void run()
	{
	   Thread t = Thread.currentThread();
	   System.out.println(t.isInterrupted()); 
       
	   for(int i=1; i<=5; i++)
		{
		   System.out.println(i);  
		   
           try
		   {
			Thread.sleep(1000);
		   }
		   catch (Exception e)
		   {
			   System.err.println("Thread is Interrupted ");
			   e.printStackTrace();
		   }
		   
		}
	}
}
public class  InterruptThread
{
	public static void main(String[] args) 
	{
        Interrupt it = new Interrupt();
		System.out.println(it.getState());  //NEW
		it.start();
		//it.interrupt();  //main thread is interrupting the child thread	
	}
}
--------------------------------------------------------------
23-01-2025
-----------
class Interrupt extends Thread
{
   @Override
   public void run()
	{
	   try
	   {
	    Thread.currentThread().interrupt(); //self interruption

	   for(int i=1; i<=10; i++)
		{
		   System.out.println("i value is :"+i);
		   Thread.sleep(1000);
		}

	   }
		catch (InterruptedException e)
		{
			System.err.println("Thread is Interrupted :"+e);
		}
		System.out.println("Child thread completed...");
	}
}
public class  InterruptThread1
{
	public static void main(String[] args) 
	{	
		Interrupt it = new Interrupt();
		it.start();	
	}
}

Note : Here child thread is interrupting itself hence for loop 
       will be executed only one time.
---------------------------------------------------------------
public class InterruptThread2
{
    public static void main(String[] args) 
	{
        Thread thread = new Thread(new MyRunnable());
        thread.start();
     
        try 
		{
          Thread.sleep(3000); //Main thread is waiting for 3 Sec
        } 
		catch (InterruptedException e) 
		{
            e.printStackTrace();
        }
        
       thread.interrupt();  
    }
}

class MyRunnable implements Runnable 
{
    @Override
    public void run() 
	{
        try 
		{
            while (!Thread.currentThread().isInterrupted())
			{
                System.out.println("Thread is running by locking the resource");
                Thread.sleep(500);
            }
        } 
		catch (Exception e) 
		{
            System.out.println("Thread interrupted gracefully.");
        } 
		finally 
		{
            System.out.println("Thread resource can be release here.");
        }
    }
}

Note : If main thread will not interrupt the child thread then child thread will not come out from infinite while loop hance 
the lock will not be released.
--------------------------------------------------------------
Deadlock :
------------
It is a situation where two or more than two threads are in blocked state forever, here threads are waiting to acquire another thread resource without releasing it's own resource.

This situation happens when multiple threads demands same resource without releasing its own attached resource so as a result we get Deadlock situation and our execution of the program will go to an infinite state as shown in the diagram. (23-JAN-25)

public class DeadlockExample
	{
  public static void main(String[] args) 
	 {
     String resource1 = new String("Ameerpet");  //(L1)
     String resource2 = new String("S R Nagar"); //(L2) 

    // t1 tries to lock resource1(L1) then resource2(L2)

    Thread t1 = new Thread() 
		{
	  @Override
      public void run() 
		  {
			  synchronized (resource1) 
				  {
			   System.out.println("Thread 1: locked resource 1");
			      try 
				   { 
				   Thread.sleep(1000);
				   } 
				   catch (Exception e) 
				   {}				  
				
				//t1 thread is waiting here for Lock2
			   synchronized (resource2) //Nested synchronized block
			   {
				System.out.println("Thread 1: locked resource 2");
			   }
             }
      }
    };


    // t2 tries to lock resource2 then resource1
    Thread t2 = new Thread() 
	{
      @Override
      public void run() 
	  {
        synchronized (resource2) 
			{
          System.out.println("Thread 2: locked resource 2");
              try 
			  { 
			  Thread.sleep(1000);
			  } 
			  catch (Exception e) 
			  {}
			//t2 thread will wait for L1  (Resourse1)
          synchronized (resource1) //Nested synchronized block
		  {
            System.out.println("Thread 2: locked resource 1");
          }
        }
      }
    };    
    t1.start();
    t2.start();
  }
}

Note : Here this situation is known as Deadlock situation because both the threads are waiting for infinite state.
---------------------------------------------------------------
New Thread life cycle :
-----------------------
New thread life cycle which is available from java 5V. Java 
software people has provided an enum called State (State is an
enum which is defined inside Thread class)

A thread is well known for independent execution, During the life cycle of a thread it passes through different states which are as follows :

1) NEW (Thread Object is created)
2) RUNNABLE (Already Started but waiting for Processor time)
3) BLOCKED (Waiting for lock/Monitor)
4) WAITING (Waiting for another thread without timeout time)
5) TIMED_WAITING (Waiting with timeout time)
6) TERMINATED (Executed run())

NEW :
-----
Whenever we create a thread instance(Thread Object) a thread comes to new state OR born state. New state does not mean that the Thread has started yet only the object or instance of Thread has been created.

RUNNABLE :
-----------
Whenever we call start() method on thread object, A thread moves to Runnable state i.e Ready to run state. Here the thread is considered "alive," but it doesn t immediately start execution unless the CPU scheduler assigns it time.

BLOCKED :
---------
If a thread is waiting for object lock OR monitor to enter inside synchronized area OR re-enter inside synchronized area then it is in blocked state.

WAITING :
---------
A thread in the waiting state is waiting for another thread to
perform a particular action but WITHOUT ANY TIMEOUT time. A thread that has called wait() method on an object is waiting for another thread to call notify() or notifyAll() on the same object OR A thread that has called join() method is waiting for a specified thread to terminate.

TIMED_WAITING :
---------------
A thread in the timed_waiting state, if we call any method which put the thread into temporarly timed_waiting state but WITH POSITIVE TIMEOUT period like sleep(lons ms), join(long ms), wait(long ms) then the Thread is considered as Timed_Waiting state.

TERMINATED :
-------------
The thread has successuflly completed it's execution in the separate stack memory.
---------------------------------------------------------------
24-01-2025
----------
Volatile Keyword in java :
--------------------------
While working in a multithreaded environment multiple threads can perform read and write operation with common variable (chances of Data inconsistency so use synchronized OR AtomicInteger) concurrently.

In order to store the value temporarly, Every thread is having local cache memory (PC Register) but if we declare a variable with volatile modifier then variable's value is not stored in a thread's local cache; it is always read from the main memory.

So the conclusion is, a volatile variable value is always read from and written directly to the main memory, which ensures that changes made by one thread are visible to all other threads immediately.


package com.nit.testing;

class SharedData
{
    private volatile boolean flag = false;

    public void startThread()
    {
        Thread writer = new Thread(() ->
        {
            try
            {
                Thread.sleep(1000);  //Writer thread will go for 1 sec waiting state
                flag = true;
                System.out.println("Writer thread make the flag value as true");
            }
            catch (InterruptedException e)
            {
                e.printStackTrace();
            }
        });

        Thread reader = new Thread(() ->
        {
            while (!flag)  //From cache memory still the value of flag is false
            {
               
            }
            System.out.println("Reader thread got the updated value");
        });

        writer.start();
        reader.start();
    }

}

public class VolatileExample
{    
    public static void main(String[] args)
    {
        new SharedData().startThread();
    }
}

Note : In the above program, remove the volatile keyword and verify the output.
----------------------------------------------------------------
Methods of Object class :
-------------------------
protected native Object clone() throws CloneNotSupportedException
---------------------------------------------------------------
Object cloning in Java is the process of creating an exact copy of the original object. In other words, it is a way of creating a new object by copying all the data and attributes from the original object. 

The clone method of Object class creates an exact copy of an object.

In order to use clone() method , a class must implements Clonable interface because we can perform cloning operation on Cloneable objects only [JVM must have additional information] otherwise cloning opertion is not possible and JVM will throw an exception at runtime java.lang.CloneNotSupportedException

We can say an object is a Cloneable object if the corresponding class implements Cloneable interface.

It throws a checked Exception i.e CloneNotSupportedException

Note :- clone() method is not the part of Clonable interface[marker interface], actually it is the method of Object class.

clone() method of Object class follows deep copy concept so hashcode will be different as well as if we modify one object content then another object content will not be modified.

clone() method of Object class has protected access modifier so we need to override clone() method in sub class.

Steps we need to follow to perform clone operation :
----------------------------------------------------
1) The class must implements Cloneable interface
2) Override clone method [throws OR try catch]
3) In this Overridden method call Object class clone method
4) Perform downcasting at the time creating duplicate object
5) Two different objects are created [deep copy]
----------------------------------------------------------------
package com.ravi.clone_method;

class Employee implements Cloneable
{
	private Integer employeeId;
	private String employeeName;
	
	public Employee(Integer employeeId, String employeeName) {
		super();
		this.employeeId = employeeId;
		this.employeeName = employeeName;
	}
		
	@Override
	public Object clone() throws CloneNotSupportedException
	{
		return super.clone();
	}	

	public void setEmployeeId(Integer employeeId) {
		this.employeeId = employeeId;
	}

	public void setEmployeeName(String employeeName) {
		this.employeeName = employeeName;
	}


	@Override
	public String toString() 
	{
				
		return "Employee [employeeId=" + employeeId + ", employeeName=" + employeeName + "]";
	}	
	
}
public class CloneMethodDemo 
{
	public static void main(String[] args) throws CloneNotSupportedException 
	{
		Employee e1 = new Employee(111,"Scott");
		
		Employee e2 = (Employee) e1.clone();  //Down-casting
		e2.setEmployeeId(999);
		e2.setEmployeeName("Raj");
		
		System.out.println(e1);
		System.out.println(e2);
		
		System.out.println(e1.hashCode());
		System.out.println(e2.hashCode());
		

	}

}
================================================================
protected void finalize() throws Throwable :
--------------------------------------------
It is a predefined method of Object class.

Garbage Collector automatically call this method just before an object is eligible for garbage collection to perform clean-up activity.

Here clean-up activity means closing the resources associated with that object like file connection, database connection, network connection and so on we can say resource de-allocation.

Note :- JVM calls finalize method only one per object.

         This method is deprecated from java 9V.


package com.ravi.finalize;

record Product(Integer productId)
{
	@Override
	public void finalize()
	{
		System.out.println("Product Object is eligible for GC");
	}
}
public class FinalizeDemo
{
	public static void main(String[] args) throws InterruptedException 
	{
        Product p1 = new Product(111);
        System.out.println(p1);
        
        p1 = null;
        
        System.gc(); //Explicitly calling GC
        
        Thread.sleep(3000);
        
        System.out.println(p1);

	}

}
----------------------------------------------------------------
25-01-2025
-----------
** What is the difference final, finally and finalize() method :


final :- It is a keyword which is used to provide some kind of          restriction like class is final, Method is
         final,variable is final.

finally :- if we open any resource as a part of try block then       that particular resource must be closed inside 
	   finally block otherwise program will be terminated ab-normally and the corresponding resource will not be closed (because the remaining lines of try block will not be executed)

finalize() :- It is a method which is automatically called by JVM just before object  destruction so if any resource (database, file and network) is associated with  that particular object then it will be closed  or de-allocated by JVM by calling finalize().

